/**
 * The Firebase project that holds online journals. Both values are public: firebase/firestore.rules
 * is what protects the data. Left empty, the app offers no online journal.
 */
export const FIREBASE = { apiKey: 'AIzaSyCxMqRAQ0jkuvzP29lbn_XRHWEUnw4BUn0', projectId: 'my-journal-9fe3d' }

export const configured = () => Boolean(FIREBASE.apiKey && FIREBASE.projectId)
