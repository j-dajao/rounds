export interface ParsedTerm {
  term: string
  definition: string
  clozeSentence: string
  sourcePage: number
}

export interface ParsedLesson {
  index: number
  title: string
  pageStart: number
  pageEnd: number
  terms: ParsedTerm[]
}

export interface ParsePdfResponse {
  fileName: string
  pageCount: number
  lessons: ParsedLesson[]
}
