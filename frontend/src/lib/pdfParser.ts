/**
 * Client-side port of the rule-based PDF flashcard extractor. No LLM, no
 * backend — runs entirely in the browser via pdf.js. Same algorithm as the
 * Python version (see project history): lessons come from repeated
 * header/footer labels or heading-style font jumps; candidate terms come
 * from bold text runs paired with the sentence or bullet that defines them.
 */
import * as pdfjsLib from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.mjs?url'
import type { ParsePdfResponse, ParsedLesson, ParsedTerm } from './api'

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl

const BULLET_RE = /^([•▪◦‣●○\-–—*]|\d+[.)])\s*/
const LESSON_LABEL_RE = /(Module|Lesson|Chapter|Unit|Topic)\s+(\d+)\s*[|:\-–]\s*([^\n]{3,90})/i
const LABEL_ARTIFACT_RE = /^(Module|Lesson|Chapter|Unit|Topic|Page)\b|\|\s*$/i
const FOOTER_TRAIL_RE = /\s*Page\s+\d+\s+(Module|Lesson|Chapter|Unit|Topic)\s+\d+\s*\|.*$/i
const SENTENCE_SPLIT_RE = /(?<=[.!?])\s+/

const MIN_TERM_LEN = 3
const MAX_TERM_LEN = 60
const MAX_TERM_WORDS = 6
const MAX_TERMS_PER_LESSON = 40
const MAX_DEFINITION_LEN = 320

// Minimal shape of pdf.js's TextItem — declared locally rather than
// importing from pdfjs-dist's internal types, which aren't part of its
// public module surface and can move between versions.
interface PdfTextItem {
  str: string
  transform: number[]
  height: number
  fontName: string
  hasEOL: boolean
}

interface Word {
  text: string
  x0: number
  top: number
  bold: boolean
  size: number
}

interface Line {
  top: number
  words: Word[]
}

interface Paragraph {
  words: Word[]
}

export async function parsePdfClientSide(file: File): Promise<ParsePdfResponse> {
  const buf = await file.arrayBuffer()
  const pdf = await pdfjsLib.getDocument({ data: buf }).promise
  const pageCount = pdf.numPages

  // pdf.js doesn't expose real bold/italic font flags on its public API (that
  // lives worker-internal, in the render pipeline). So instead: find the
  // "body" font by how much text uses it — overwhelmingly the most common —
  // and treat any other font as an emphasis candidate. Distinguished later by
  // run length, since short emphasized runs look like bold terms while long
  // ones tend to be italicized clauses, not flashcard-worthy terms.
  const pageTexts: string[] = []
  const pageRawWords: { text: string; x0: number; top: number; fontName: string; size: number }[][] = []
  const fontCharCounts = new Map<string, number>()

  for (let i = 1; i <= pageCount; i++) {
    const page = await pdf.getPage(i)
    const content = await page.getTextContent()
    const words: { text: string; x0: number; top: number; fontName: string; size: number }[] = []
    let text = ''
    for (const item of content.items as PdfTextItem[]) {
      if (!item.str || !item.str.trim()) {
        if ('str' in item && item.hasEOL) text += '\n'
        continue
      }
      const size = Math.abs(item.transform[3]) || Math.abs(item.transform[0]) || item.height
      words.push({ text: item.str, x0: item.transform[4], top: -item.transform[5], fontName: item.fontName, size })
      fontCharCounts.set(item.fontName, (fontCharCounts.get(item.fontName) ?? 0) + item.str.length)
      text += item.str + (item.hasEOL ? '\n' : ' ')
    }
    pageTexts.push(text)
    pageRawWords.push(words)
    page.cleanup()
  }

  const bodyFont = [...fontCharCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? ''
  const pageWordsList: Word[][] = pageRawWords.map((words) =>
    words.map((w) => ({ text: w.text, x0: w.x0, top: w.top, size: w.size, bold: w.fontName !== bodyFont }))
  )

  const lessonRanges = detectLessons(pageTexts, pageWordsList, pageCount)

  const lessons: ParsedLesson[] = lessonRanges.map(([title, start, end], i) => {
    const terms: ParsedTerm[] = []
    const seen = new Set<string>()
    for (let pageNum = start; pageNum <= end; pageNum++) {
      if (terms.length >= MAX_TERMS_PER_LESSON) break
      const words = pageWordsList[pageNum - 1]
      if (!words.length) continue
      for (const term of extractTermsFromPage(words, pageNum)) {
        const key = term.term.trim().toLowerCase()
        if (seen.has(key) || key.length < MIN_TERM_LEN) continue
        seen.add(key)
        terms.push(term)
        if (terms.length >= MAX_TERMS_PER_LESSON) break
      }
    }
    return { index: i + 1, title, pageStart: start, pageEnd: end, terms }
  })

  return { fileName: file.name, pageCount, lessons }
}

function detectLessons(pageTexts: string[], pageWordsList: Word[][], pageCount: number): [string, number, number][] {
  const labels = new Map<number, string>()
  pageTexts.forEach((text, i) => {
    const m = text.match(LESSON_LABEL_RE)
    if (m) labels.set(i, `${cap(m[1])} ${m[2]} | ${m[3].trim()}`)
  })

  let groups = groupByLabel(labels, pageCount)
  if (groups.length >= 2) return groups

  const headingLabels = detectFontHeadings(pageWordsList)
  groups = groupByLabel(headingLabels, pageCount)
  if (groups.length >= 2) return groups

  const chunkSize = pageCount > 0 ? Math.max(3, Math.floor(pageCount / 8)) : 1
  groups = []
  let i = 0
  let idx = 1
  while (i < pageCount) {
    const end = Math.min(i + chunkSize, pageCount)
    groups.push([`Section ${idx}`, i + 1, end])
    i = end
    idx++
  }
  return groups.length ? groups : [['Section 1', 1, Math.max(pageCount, 1)]]
}

function groupByLabel(labels: Map<number, string>, pageCount: number): [string, number, number][] {
  const groups: [string, number, number][] = []
  let currentLabel: string | null = null
  let currentStart = 0
  for (let i = 0; i < pageCount; i++) {
    const label: string | null = labels.has(i) ? labels.get(i)! : currentLabel
    if (label !== currentLabel) {
      if (currentLabel !== null) groups.push([currentLabel, currentStart + 1, i])
      currentLabel = label
      currentStart = i
    }
  }
  if (currentLabel !== null) groups.push([currentLabel, currentStart + 1, pageCount])
  return groups
}

function detectFontHeadings(pageWordsList: Word[][]): Map<number, string> {
  const sizeCounts = new Map<number, number>()
  for (const words of pageWordsList) {
    for (const w of words) {
      const r = Math.round(w.size)
      sizeCounts.set(r, (sizeCounts.get(r) ?? 0) + 1)
    }
  }
  if (sizeCounts.size === 0) return new Map()
  const bodySize = [...sizeCounts.entries()].sort((a, b) => b[1] - a[1])[0][0]

  const labels = new Map<number, string>()
  pageWordsList.forEach((words, i) => {
    const lines = groupLines(words)
    for (const line of lines) {
      if (!line.words.length || line.words.length > 8) continue
      const avgSize = line.words.reduce((a, w) => a + w.size, 0) / line.words.length
      const text = line.words.map((w) => w.text).join(' ').trim()
      if (avgSize >= bodySize + 1.5 && text.length >= 4 && !BULLET_RE.test(text)) {
        labels.set(i, text)
        break
      }
    }
  })
  return labels
}

function groupLines(words: Word[], tolerance = 3): Line[] {
  const lines: Line[] = []
  for (const w of [...words].sort((a, b) => a.top - b.top || a.x0 - b.x0)) {
    const line = lines.find((l) => Math.abs(l.top - w.top) <= tolerance)
    if (line) line.words.push(w)
    else lines.push({ top: w.top, words: [w] })
  }
  for (const l of lines) l.words.sort((a, b) => a.x0 - b.x0)
  lines.sort((a, b) => a.top - b.top)
  return lines
}

function groupParagraphs(lines: Line[]): Paragraph[] {
  const paragraphs: Paragraph[] = []
  let current: Paragraph | null = null
  for (const line of lines) {
    const text = line.words.map((w) => w.text).join(' ').trim()
    const startsNew = BULLET_RE.test(text) || current === null
    if (startsNew) {
      if (current) paragraphs.push(current)
      current = { words: [...line.words] }
    } else {
      current!.words.push(...line.words)
    }
  }
  if (current) paragraphs.push(current)
  return paragraphs
}

function extractTermsFromPage(words: Word[], pageNum: number): ParsedTerm[] {
  const lines = groupLines(words)
  const paragraphs = groupParagraphs(lines)
  const results: ParsedTerm[] = []

  paragraphs.forEach((para, paraIdx) => {
    const paraWords = para.words.filter((w) => !BULLET_RE.test(w.text))
    if (!paraWords.length) return

    const spans: { start: number; end: number; word: Word }[] = []
    let text = ''
    let offset = 0
    for (const w of paraWords) {
      if (text) {
        text += ' '
        offset += 1
      }
      const start = offset
      text += w.text
      offset += w.text.length
      spans.push({ start, end: offset, word: w })
    }

    const footerMatch = text.match(FOOTER_TRAIL_RE)
    let paraText = text
    let usableSpans = spans
    if (footerMatch && footerMatch.index !== undefined) {
      paraText = text.slice(0, footerMatch.index)
      usableSpans = spans.filter((s) => s.end <= footerMatch.index!)
    }

    const boldPhrases = mergeBoldRuns(usableSpans)
    if (!boldPhrases.length) return

    const isBareHeading = boldPhrases.length === 1 && norm(boldPhrases[0].text) === norm(paraText)

    for (const phrase of boldPhrases) {
      const termText = phrase.text.trim().replace(/^[\s.:\-–—]+|[\s.:\-–—]+$/g, '')
      if (termText.length < MIN_TERM_LEN || /^\d+$/.test(termText)) continue
      if (LABEL_ARTIFACT_RE.test(termText)) continue
      // Without real bold/italic detection (see note above parsePdfClientSide),
      // long emphasized runs are more likely an italicized clause than a
      // flashcard-worthy term — skip them unless it's the whole heading.
      if (!isBareHeading && (termText.length > MAX_TERM_LEN || termText.split(/\s+/).length > MAX_TERM_WORDS)) continue
      // A lowercase-starting *multi-word* run is almost always a grabbed
      // mid-sentence fragment, not a term — but keep single lowercase words
      // (e.g. "cytosol"), since real terms are often lowercase jargon.
      const wordCount = termText.split(/\s+/).length
      if (wordCount > 1 && !/^[A-Z0-9]/.test(termText)) continue

      let definition: string
      let cloze: string
      if (isBareHeading) {
        definition = followingText(paragraphs, paraIdx)
        cloze = ''
      } else {
        const r = sentenceForSpan(paraText, phrase.start, phrase.end, termText)
        definition = r.sentence
        cloze = r.cloze
      }

      definition = definition.trim()
      if (!definition) continue

      results.push({
        term: termText,
        definition: definition.slice(0, MAX_DEFINITION_LEN),
        clozeSentence: cloze.slice(0, MAX_DEFINITION_LEN),
        sourcePage: pageNum,
      })
    }
  })

  return results
}

function mergeBoldRuns(spans: { start: number; end: number; word: Word }[]) {
  const phrases: { start: number; end: number; text: string }[] = []
  let current: { start: number; end: number; text: string } | null = null
  for (const { start, end, word } of spans) {
    if (word.bold) {
      if (current && start - current.end <= 2) {
        current.end = end
        current.text = (current.text + ' ' + word.text).trim()
      } else {
        if (current) phrases.push(current)
        current = { start, end, text: word.text }
      }
    } else {
      if (current) phrases.push(current)
      current = null
    }
  }
  if (current) phrases.push(current)
  return phrases
}

function sentenceForSpan(paraText: string, start: number, end: number, termText: string) {
  const sentences = paraText.split(SENTENCE_SPLIT_RE)
  let cursor = 0
  for (const sentence of sentences) {
    const sStart = paraText.indexOf(sentence, cursor)
    const sEnd = sStart + sentence.length
    cursor = sEnd
    if (sStart <= start && start < sEnd) {
      const cloze = sentence.slice(0, start - sStart) + '____' + sentence.slice(end - sStart)
      return { sentence: sentence.trim(), cloze: cloze.trim() }
    }
  }
  const cloze = paraText.replace(termText, '____')
  return { sentence: paraText.trim(), cloze: cloze.trim() }
}

function followingText(paragraphs: Paragraph[], index: number, maxParagraphs = 2): string {
  const parts: string[] = []
  for (const para of paragraphs.slice(index + 1, index + 1 + maxParagraphs)) {
    const text = para.words
      .filter((w) => !BULLET_RE.test(w.text))
      .map((w) => w.text)
      .join(' ')
      .trim()
    if (text) parts.push(text)
  }
  return parts.join(' ')
}

function norm(s: string): string {
  return s.replace(/\s+/g, ' ').trim().replace(/^[\s.:\-–—]+|[\s.:\-–—]+$/g, '').toLowerCase()
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase()
}
