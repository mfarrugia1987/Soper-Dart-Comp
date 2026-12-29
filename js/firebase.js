// Firebase browser SDK, no npm or paid hosting required.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import { getFirestore, doc, getDoc, collection, onSnapshot, setDoc, deleteDoc } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';
const firebaseConfig = {
  apiKey: 'AIzaSyAbhkDjBVrI9bWmnThIIMQRuWCyMufPujU',
  authDomain: 'soper-dart-comp.firebaseapp.com',
  projectId: 'soper-dart-comp',
  storageBucket: 'soper-dart-comp.firebasestorage.app',
  messagingSenderId: '288598356410',
  appId: '1:288598356410:web:71f9e4c7b32934a1d6ad83'
};
const firebaseApp = initializeApp(firebaseConfig);
export const auth = getAuth(firebaseApp);
const db = getFirestore(firebaseApp);
export { onAuthStateChanged, signOut };
export async function loginGoogle() { return signInWithPopup(auth, new GoogleAuthProvider()); }
export async function loginEmail(email, password) { return signInWithEmailAndPassword(auth, email, password); }
export async function registerEmail(email, password) { return createUserWithEmailAndPassword(auth, email, password); }
export async function getMembership(uid) {
  const snapshot = await getDoc(doc(db, 'members', uid));
  return snapshot.exists() && snapshot.data().active === true ? snapshot.data() : null;
}
export function subscribeCollection(name, callback, onError) {
  return onSnapshot(collection(db, name), snapshot => callback(snapshot.docs.map(d => ({...d.data(), id:d.id}))), onError);
}
export async function savePlayer(player) { return setDoc(doc(db, 'players', player.id), player); }
export async function deletePlayer(id) { return deleteDoc(doc(db, 'players', id)); }
export async function saveCompletedGame(game) {
  if (game.status !== 'completed') throw new Error('Game is not complete');
  return setDoc(doc(db, 'games', game.id), { ...game, createdBy: auth.currentUser.uid });
}
export async function deleteCompletedGame(id) { return deleteDoc(doc(db, 'games', id)); }
