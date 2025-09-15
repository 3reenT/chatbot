import {
  collection,
  addDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  setDoc,
} from "firebase/firestore";
import { db, now } from "../lib/firebase";

await addDoc(collection(db, "users", uid, "chats", chatId, "messages"), {
  role,
  content,
  createdAt: now(), 
  currentProvider: selectedProvider,
  currentModel: selectedModelId,

});
