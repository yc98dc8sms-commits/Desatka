import { useEffect, useState } from "react";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { ref, onValue, query, orderByChild, limitToLast, set } from "firebase/database";
import { auth, db } from "./firebase";
import LoadingScreen from "./components/LoadingScreen";
import AuthScreen from "./components/AuthScreen";
import Sidebar from "./components/Sidebar";
import ChatView from "./components/ChatView";
import AdminPanel from "./components/AdminPanel";
import NewChatModal from "./components/NewChatModal";
import { AVATARS } from "./lib/constants";

export default function App() {
  const [booted, setBooted] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState(null);

  const [profile, setProfile] = useState(null);
  const [users, setUsers] = useState({});
  const [adminUid, setAdminUid] = useState(null);
  const [chatIds, setChatIds] = useState([]);
  const [chats, setChats] = useState({});
  const [lastMsgs, setLastMsgs] = useState({});
  const [stickers, setStickers] = useState({});
  const [activeChatId, setActiveChatId] = useState(null);
  const [showNewChat, setShowNewChat] = useState(false);
  const [showAdmin, setShowAdmin] = useState(false);

  const uid = user?.uid || null;

  useEffect(() => {
    const timer = setTimeout(() => setBooted(true), 2300);
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
    return () => {
      clearTimeout(timer);
      unsub();
    };
  }, []);

  // Профиль и общие справочники текущего пользователя.
  useEffect(() => {
    if (!uid) {
      setProfile(null);
      setUsers({});
      setAdminUid(null);
      setChatIds([]);
      setChats({});
      setLastMsgs({});
      setStickers({});
      setActiveChatId(null);
      return;
    }

    const unsubs = [];

    const profileRef = ref(db, `users/${uid}`);
    unsubs.push(
      onValue(
        profileRef,
        (snap) => {
          if (snap.exists()) {
            setProfile({ uid, ...snap.val() });
          } else if (user) {
            const fallbackName = (user.displayName || (user.email || "user").split("@")[0]).trim();
            const email = user.email || "";
            set(profileRef, {
              uid,
              name: fallbackName || "Пользователь",
              email,
              emailLower: email.toLowerCase(),
              avatar: AVATARS[Math.floor(Math.random() * AVATARS.length)],
              createdAt: Date.now(),
            }).catch(() => {});
          }
        },
        () => {
          // Нет доступа к базе (правила не опубликованы) — работаем с данными из Auth.
          setProfile({
            uid,
            name: user?.displayName || (user?.email || "user").split("@")[0],
            email: user?.email || "",
            avatar: "🙂",
          });
        }
      )
    );

    unsubs.push(
      onValue(
        ref(db, "config/admin"),
        (s) => setAdminUid(s.val() || null),
        () => {}
      )
    );
    unsubs.push(
      onValue(
        ref(db, "users"),
        (s) => setUsers(s.val() || {}),
        () => {}
      )
    );
    unsubs.push(
      onValue(
        ref(db, `userChats/${uid}`),
        (s) => setChatIds(s.exists() ? Object.keys(s.val()) : []),
        () => {}
      )
    );
    unsubs.push(
      onValue(
        ref(db, `stickers/${uid}`),
        (s) => setStickers(s.val() || {}),
        () => {}
      )
    );

    return () => unsubs.forEach((fn) => fn());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid]);

  // Метаданные чатов и последнее сообщение для каждого чата.
  const chatIdsKey = chatIds.slice().sort().join(",");
  useEffect(() => {
    if (!uid || !chatIdsKey) return;
    const ids = chatIdsKey.split(",");
    const unsubs = [];
    ids.forEach((id) => {
      unsubs.push(
        onValue(
          ref(db, `chats/${id}`),
          (s) => {
            setChats((prev) => ({
              ...prev,
              [id]: s.exists() ? { id, ...s.val() } : null,
            }));
          },
          () => {}
        )
      );
      const lastQuery = query(
        ref(db, `messages/${id}`),
        orderByChild("createdAt"),
        limitToLast(1)
      );
      unsubs.push(
        onValue(
          lastQuery,
          (s) => {
            let last = null;
            s.forEach((c) => {
              last = { id: c.key, ...c.val() };
            });
            setLastMsgs((prev) => ({ ...prev, [id]: last }));
          },
          () => {}
        )
      );
    });
    return () => unsubs.forEach((fn) => fn());
  }, [uid, chatIdsKey]);

  if (!booted || !authReady) return <LoadingScreen />;
  if (!user) return <AuthScreen />;
  if (!profile) return <LoadingScreen caption="Синхронизация профиля…" />;

  const chatList = chatIds
    .map((id) => chats[id])
    .filter((c) => c && c.members && c.members[uid])
    .sort((a, b) => (lastMsgs[b.id]?.createdAt || 0) - (lastMsgs[a.id]?.createdAt || 0));

  const activeChat = chatList.find((c) => c.id === activeChatId) || null;

  return (
    <div className={"app-shell" + (activeChat ? " has-chat" : "")}>
      <Sidebar
        profile={profile}
        users={users}
        chats={chatList}
        lastMsgs={lastMsgs}
        activeChatId={activeChatId}
        onSelect={setActiveChatId}
        onNew={() => setShowNewChat(true)}
        onAdmin={() => setShowAdmin(true)}
        onLogout={() => signOut(auth)}
        isAdmin={adminUid === uid}
      />

      {activeChat ? (
        <ChatView
          key={activeChat.id}
          chat={activeChat}
          profile={profile}
          users={users}
          stickers={stickers}
          onBack={() => setActiveChatId(null)}
        />
      ) : (
        <div className="chat-placeholder">
          <div className="placeholder-orbit">
            <span className="placeholder-ring" />
            <span className="placeholder-icon">⚡</span>
          </div>
          <h2>Выбери чат слева</h2>
          <p>Или нажми «＋», чтобы начать личную переписку, собрать группу, создать канал или бота.</p>
        </div>
      )}

      {showNewChat && (
        <NewChatModal
          profile={profile}
          users={users}
          onClose={() => setShowNewChat(false)}
          onCreated={(id) => {
            setShowNewChat(false);
            setActiveChatId(id);
          }}
        />
      )}

      {showAdmin && (
        <AdminPanel
          uid={uid}
          adminUid={adminUid}
          users={users}
          profile={profile}
          onClose={() => setShowAdmin(false)}
        />
      )}
    </div>
  );
}
