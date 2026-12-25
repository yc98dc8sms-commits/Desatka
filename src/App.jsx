import { useEffect, useState } from "react";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { ref, onValue, query, orderByChild, limitToLast, set, update, remove } from "firebase/database";
import { auth, db } from "./firebase";
import LoadingScreen from "./components/LoadingScreen";
import AuthScreen from "./components/AuthScreen";
import Sidebar from "./components/Sidebar";
import ChatView from "./components/ChatView";
import AdminPanel from "./components/AdminPanel";
import NewChatModal from "./components/NewChatModal";
import SettingsModal from "./components/SettingsModal";
import GiftShop from "./components/GiftShop";
import SecurityGate, { BannedScreen } from "./components/SecurityGate";
import { AVATARS, START_DES, findTheme } from "./lib/constants";
import { getSessionId, describeDevice } from "./lib/security";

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
  const [settings, setSettings] = useState({});
  const [privateData, setPrivateData] = useState(null);
  const [privateReady, setPrivateReady] = useState(false);
  const [unlockedUid, setUnlockedUid] = useState(null);
  const [activeChatId, setActiveChatId] = useState(null);
  const [showNewChat, setShowNewChat] = useState(false);
  const [showAdmin, setShowAdmin] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showShop, setShowShop] = useState(false);
  const [sid] = useState(getSessionId);

  const uid = user?.uid || null;

  useEffect(() => {
    const timer = setTimeout(() => setBooted(true), 2300);
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setUnlockedUid(null);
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
      setSettings({});
      setPrivateData(null);
      setPrivateReady(false);
      setActiveChatId(null);
      return;
    }

    setPrivateReady(false);
    const unsubs = [];

    const profileRef = ref(db, `users/${uid}`);
    unsubs.push(
      onValue(
        profileRef,
        (snap) => {
          if (snap.exists()) {
            const val = snap.val() || {};
            if (typeof val.des !== "number") {
              // Старым аккаунтам начисляем стартовый баланс один раз (разрешено правилами).
              update(profileRef, { des: START_DES }).catch(() => {});
            }
            setProfile({
              uid,
              ...val,
              des: typeof val.des === "number" ? val.des : START_DES,
            });
          } else if (user) {
            const fallbackName = (user.displayName || (user.email || "user").split("@")[0]).trim();
            const email = user.email || "";
            set(profileRef, {
              uid,
              name: fallbackName || "Пользователь",
              email,
              emailLower: email.toLowerCase(),
              avatar: AVATARS[Math.floor(Math.random() * AVATARS.length)],
              des: START_DES,
              rulesAccepted: true,
              rulesAcceptedAt: Date.now(),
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
            des: 0,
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
    unsubs.push(
      onValue(
        ref(db, `settings/${uid}`),
        (s) => setSettings(s.val() || {}),
        () => {}
      )
    );
    unsubs.push(
      onValue(
        ref(db, `private/${uid}`),
        (s) => {
          setPrivateData(s.val() || {});
          setPrivateReady(true);
        },
        () => {
          setPrivateData({});
          setPrivateReady(true);
        }
      )
    );

    return () => unsubs.forEach((fn) => fn());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid]);

  // Тема оформления.
  useEffect(() => {
    if (!uid) return;
    const t = findTheme(settings?.theme);
    const root = document.documentElement;
    root.style.setProperty("--violet", t.accent);
    root.style.setProperty("--cyan", t.accent2);
    root.style.setProperty("--bg", t.bg);
    root.style.setProperty("--bg-2", t.bg2);
  }, [uid, settings?.theme]);

  // Учёт активной сессии. Если запись сессии удалили из настроек, выходим.
  useEffect(() => {
    if (!uid || unlockedUid !== uid) return;
    let created = false;
    const sref = ref(db, `sessions/${uid}/${sid}`);
    const now = Date.now();
    set(sref, { ua: describeDevice(), createdAt: now, lastActive: now })
      .then(() => {
        created = true;
      })
      .catch(() => {});
    const unsub = onValue(
      sref,
      (snap) => {
        if (!snap.exists() && created) {
          created = false;
          signOut(auth).catch(() => {});
        }
      },
      () => {}
    );
    const timer = setInterval(() => {
      update(sref, { lastActive: Date.now() }).catch(() => {});
    }, 60000);
    return () => {
      clearInterval(timer);
      unsub();
      remove(sref).catch(() => {});
    };
  }, [uid, unlockedUid, sid]);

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
  if (!profile || !privateReady) return <LoadingScreen caption="Синхронизация профиля…" />;
  if (profile.banned === true) {
    return <BannedScreen profile={profile} onLogout={() => signOut(auth)} />;
  }

  const security = privateData?.security || {};
  const needGate = !!security.cloudHash || security.totpEnabled === true;
  if (needGate && unlockedUid !== uid) {
    return (
      <SecurityGate
        profile={profile}
        security={security}
        onUnlocked={() => setUnlockedUid(uid)}
        onLogout={() => signOut(auth)}
      />
    );
  }

  const chatList = chatIds
    .map((id) => chats[id])
    .filter((c) => c && c.members && c.members[uid])
    .sort((a, b) => (lastMsgs[b.id]?.createdAt || 0) - (lastMsgs[a.id]?.createdAt || 0));

  const activeChat = chatList.find((c) => c.id === activeChatId) || null;

  const dim = typeof settings?.dim === "number" ? settings.dim : 0.45;
  const shellStyle = settings?.bg
    ? {
        backgroundImage: `linear-gradient(rgba(4,4,12,${dim}), rgba(4,4,12,${dim})), url("${String(
          settings.bg
        ).replace(/"/g, "%22")}")`,
        backgroundSize: "cover",
        backgroundPosition: "center",
        backgroundAttachment: "fixed",
      }
    : undefined;

  return (
    <div className={"app-shell liquid" + (activeChat ? " has-chat" : "")} style={shellStyle}>
      <Sidebar
        profile={profile}
        users={users}
        chats={chatList}
        lastMsgs={lastMsgs}
        activeChatId={activeChatId}
        onSelect={setActiveChatId}
        onNew={() => setShowNewChat(true)}
        onAdmin={() => setShowAdmin(true)}
        onShop={() => setShowShop(true)}
        onSettings={() => setShowSettings(true)}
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
          <div className="placeholder-brand">⚡ Desatka</div>
          <div className="placeholder-orbit">
            <span className="placeholder-ring" />
            <span className="placeholder-icon">⚡</span>
          </div>
          <h2>Выбери чат слева</h2>
          <p>
            Или нажми «＋», чтобы начать личную переписку, собрать группу, создать канал или бота. В
            магазине 🎁 можно купить подарки за Des.
          </p>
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

      {showShop && (
        <GiftShop
          profile={profile}
          users={users}
          onClose={() => setShowShop(false)}
          onSent={(chatId) => {
            setShowShop(false);
            setActiveChatId(chatId);
          }}
        />
      )}

      {showSettings && (
        <SettingsModal
          uid={uid}
          profile={profile}
          settings={settings}
          security={security}
          sid={sid}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  );
}
