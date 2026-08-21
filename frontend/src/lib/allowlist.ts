// Only these Google accounts are allowed to sign in and sync data. Anyone
// else who signs in gets rejected and dropped back to guest mode — this is
// a UX nicety only, the real enforcement is in firestore.rules (client code
// can always be bypassed, security rules can't). Keep both lists in sync,
// and redeploy rules after editing either one:
//   firebase deploy --only firestore:rules


//save this shit for firebase
// function isAllowedUser() {
//   return request.auth != null &&
//     request.auth.token.email in [
//       'daseconddajao@gmail.com',
//       'monicaflorido17@gmail.com',
//       'friend@gmail.com'
//     ];
// } 
export const ALLOWED_EMAILS = ['daseconddajao@gmail.com','tiredvetstudent8@gmail.com', 'monicaflorido17@gmail.com','jasmineclaire0722@gmail.com', 'friend@gmail.com']

export function isAllowedEmail(email: string | null | undefined): boolean {
  return !!email && ALLOWED_EMAILS.includes(email)
}
