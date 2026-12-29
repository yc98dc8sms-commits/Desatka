import { useEffect, useRef, useState } from "react";
import { onAuthStateChanged, signOut } from "firebase/auth";
import {
  ref,
  onValue,
  query,
  runTransaction,
  orderByChild,
  limitToLast,
  set,
  update,
  remove,
  push,
  get,
} from "firebase/database";
import { auth, db } from "./firebase";
import LoadingScreen from "./components/LoadingScreen";
import AuthScreen from "./components/AuthScreen";
import Sidebar from "./components/Sidebar";
import ChatView from "./components/ChatView";
import AdminPanel from "./components/AdminPanel";
import NewChatModal from "./components/NewChatModal";
import GiftShop from "./components/GiftShop";
import BottomNav from "./components/BottomNav";
import CallsTab from "./components/CallsTab";
import SettingsScreen from "./components/SettingsScreen";
import ProfileView from "./components/ProfileView";
import SecurityGate, { BannedScreen } from "./components/SecurityGate";
import { AVATARS, START_DES, desBalance, findTheme, previewText, themeMode } from "./lib/constants";
import { getSessionId, describeDevice } from "./lib/security";

const PHONE_DOMAIN = "phone.desatka.app";

function saveAccount(profile) {
  if (!profile) return;
  const email = profile.email || profile.phone || "";
  if (!email) return;
  try {
    const list = JSON.parse(localStorage.getItem("desatka_accounts") || "[]");
    const next = [{ email, name: profile.name || email }, ...list.filter((a) => a.email !== email)].slice(0, 10);
    localStorage.setItem("desatka_accounts", JSON.stringify(next));
  } catch {
    // ignore
  }
}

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
  const [tab, setTab] = useState("chats");
  const [activeChatId, setActiveChatId] = useState(null);
  const [viewUid, setViewUid] = useState(null);
  const [showNewChat, setShowNewChat] = useState(false);
  const [showAdmin, setShowAdmin] = useState(false);
  const [showShop, setShowShop] = useState(false);
  const [shopTo, setShopTo] = useState("");
  const [payUid, setPayUid] = useState(null);
  const [scheduled, setScheduled] = useState({});
  const [calls, setCalls] = useState({});
  const [seen, setSeen] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("desatka_seen") || "{}") || {};
    } catch {
      return {};
    }
  });
  const [sid] = useState(getSessionId);
  const notifiedRef = useRef({});
  const mountAtRef = useRef(Date.now());

  const uid = user?.uid || null;

  useEffect(() => {
    const timer = setTimeout(() => setBooted(true), 2300);
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setUnlockedUid(null);
      setAuthReady(true);
    });
    // Параметры ссылки: ?ref=uid (реферал) и ?u=uid (профиль по QR).
    try {
      const p = new URLSearchParams(window.location.search);
      const refParam = p.get("ref");
      if (refParam) localStorage.setItem("desatka_ref", refParam);
      const u = p.get("u");
      if (u) setViewUid(u);
      const pay = p.get("pay");
      if (pay) setPayUid(pay);
    } catch {
      // ignore
    }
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
      setCalls({});
      setPrivateData(null);
      setPrivateReady(false);
      setActiveChatId(null);
      setViewUid(null);
      setTab("chats");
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
              update(profileRef, { des: START_DES }).catch(() => {});
            }
            const p = {
              uid,
              ...val,
              des: typeof val.des === "number" ? val.des : START_DES,
            };
            setProfile(p);
            saveAccount(p);
          } else if (user) {
            const email = user.email || "";
            const fallbackName = (user.displayName || (email || "user").split("@")[0]).trim();
            const isPhone = email.toLowerCase().endsWith("@" + PHONE_DOMAIN);
            const phone = isPhone ? "+" + email.split("@")[0] : "";
            set(profileRef, {
              uid,
              name: fallbackName || "Пользователь",
              email,
              emailLower: email.toLowerCase(),
              phone,
              phoneVerified: isPhone,
              avatar: AVATARS[Math.floor(Math.random() * AVATARS.length)],
              frame: "none",
              des: START_DES,
              rulesAccepted: true,
              rulesAcceptedAt: Date.now(),
              createdAt: Date.now(),
            }).catch(() => {});
          }
        },
        () => {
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
        ref(db, `scheduled/${uid}`),
        (s) => setScheduled(s.val() || {}),
        () => {}
      )
    );
    unsubs.push(
      onValue(
        ref(db, `calls/${uid}`),
        (s) => setCalls(s.val() || {}),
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

  // Тема оформления: 2 стандартные темы и расписание (тёмная/светлая по времени).
  useEffect(() => {
    if (!uid) return undefined;
    const apply = () => {
      let themeId = settings?.theme;
      if (settings?.autoTheme) {
        const now = new Date();
        const mins = now.getHours() * 60 + now.getMinutes();
        const toMin = (s, def) => {
          const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || ""));
          return m ? Number(m[1]) * 60 + Number(m[2]) : def;
        };
        const from = toMin(settings.darkFrom, 22 * 60);
        const to = toMin(settings.darkTo, 7 * 60);
        const dark = from <= to ? mins >= from && mins < to : mins >= from || mins < to;
        themeId = dark ? "dark" : "light";
      }
      const t = findTheme(themeId);
      const root = document.documentElement;
      root.dataset.mode = themeMode(themeId);
      root.style.setProperty("--violet", t.accent);
      root.style.setProperty("--cyan", t.accent2);
      root.style.setProperty("--bg", t.bg);
      root.style.setProperty("--bg-2", t.bg2);
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute("content", t.bg);
    };
    apply();
    if (!settings?.autoTheme) return undefined;
    const timer = setInterval(apply, 60000);
    return () => clearInterval(timer);
  }, [uid, settings?.theme, settings?.autoTheme, settings?.darkFrom, settings?.darkTo]);

  // Уведомления о новых сообщениях, пока сайт открыт.
  useEffect(() => {
    if (!uid) return;
    Object.entries(lastMsgs).forEach(([id, m]) => {
      if (!m || !m.senderId || m.senderId === uid) return;
      if (String(m.senderId).startsWith("bot:")) return;
      if ((m.createdAt || 0) <= mountAtRef.current) return;
      const key = id + ":" + m.createdAt;
      if (notifiedRef.current[key]) return;
      notifiedRef.current[key] = true;
      if (id === activeChatId) return;
      if (typeof Notification !== "undefined" && Notification.permission === "granted") {
        try {
          const n = new Notification("Desatka", {
            body: previewText(m, chats[id]),
            tag: key,
          });
          n.onclick = () => {
            window.focus();
            setActiveChatId(id);
            n.close();
          };
        } catch {
          // ignore
        }
      }
    });
  }, [lastMsgs, chats, uid, activeChatId]);

  // Новая учётная запись без темы получает стандартную тему «Белый на чёрном».
  useEffect(() => {
    if (!uid || !settings || settings.theme) return;
    update(ref(db, `settings/${uid}`), { theme: "dark" }).catch(() => {});
  }, [uid, settings]);

  // Отметка прочитанного чата: активный чат считается прочитанным.
  useEffect(() => {
    if (!activeChatId) return;
    setSeen((prev) => {
      const next = { ...prev, [activeChatId]: Date.now() };
      try {
        localStorage.setItem("desatka_seen", JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, [activeChatId, lastMsgs[activeChatId]?.createdAt]);

  // Реферальная программа: +500 Des пригласившему при регистрации друга.
  useEffect(() => {
    if (!uid || !profile || !privateReady) return;
    let refUid = null;
    try {
      refUid = localStorage.getItem("desatka_ref");
    } catch {
      // ignore
    }
    if (!refUid || refUid === uid) return;
    if (profile.referredBy) {
      try {
        localStorage.removeItem("desatka_ref");
      } catch {
        // ignore
      }
      return;
    }
    if (!users[refUid]) return;
    (async () => {
      try {
        const exists = await get(ref(db, `referrals/${refUid}/${uid}`));
        if (exists.exists()) {
          try {
            localStorage.removeItem("desatka_ref");
          } catch {
            // ignore
          }
          return;
        }
        const nextDes = desBalance(users[refUid]) + 500;
        await update(ref(db), {
          [`referrals/${refUid}/${uid}`]: {
            at: Date.now(),
            bonus: 500,
            credited: true,
            name: profile.name || "",
            uid,
          },
          [`users/${refUid}/des`]: nextDes,
          [`users/${uid}/referredBy`]: refUid,
        });
        try {
          localStorage.removeItem("desatka_ref");
        } catch {
          // ignore
        }
      } catch {
        // правила могут ещё не пропускать — попробуем при следующем запуске
      }
    })();
  }, [uid, profile, users, privateReady]);

  // Отправка запланированных сообщений, пока приложение открыто.
  useEffect(() => {
    if (!uid || !profile) return;
    const timer = setInterval(async () => {
      const now = Date.now();
      for (const [id, s] of Object.entries(scheduled || {})) {
        if (s && s.at && s.at <= now && s.chatId) {
          try {
            await push(ref(db, `messages/${s.chatId}`), {
              senderId: uid,
              senderName: profile.name,
              senderAvatar: profile.avatar || "🙂",
              type: "text",
              text: s.text || "",
              createdAt: now,
            });
            await remove(ref(db, `scheduled/${uid}/${id}`));
          } catch {
            // попробуем позже
          }
        }
      }
    }, 20000);
    return () => clearInterval(timer);
  }, [uid, profile, scheduled]);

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

  // Начисление Des продавцу за проданный NFT с маркета.
  useEffect(() => {
    if (!uid) return;
    let stopped = false;
    get(ref(db, `marketCredits/${uid}`))
      .then(async (snap) => {
        if (stopped || !snap.exists()) return;
        const entries = Object.entries(snap.val() || {});
        for (const [buyer, credit] of entries) {
          const amount = Math.floor(Number(credit?.amount) || 0);
          if (amount <= 0) continue;
          try {
            await runTransaction(ref(db, `users/${uid}/des`), (cur) =>
              (typeof cur === "number" ? cur : 0) + amount
            );
            await remove(ref(db, `marketCredits/${uid}/${buyer}`));
          } catch {
            // попробуем при следующем запуске
          }
        }
      })
      .catch(() => {});
    return () => {
      stopped = true;
    };
  }, [uid]);

  useEffect(() => {
    if (!uid) {
      mountAtRef.current = Date.now();
      notifiedRef.current = {};
    }
  }, [uid]);

  const unreadCount = uid
    ? chatIds.filter((id) => {
        const c = chats[id];
        const m = lastMsgs[id];
        return (
          c &&
          c.members &&
          c.members[uid] &&
          m &&
          m.senderId &&
          m.senderId !== uid &&
          (m.createdAt || 0) > (seen[id] || 0)
        );
      }).length
    : 0;

  // eslint-disable-next-line react-hooks/rules-of-hooks
  useEffect(() => {
    document.title = unreadCount > 0 ? `(${unreadCount}) Desatka` : "Desatka — мессенджер";
  }, [unreadCount]);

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

  const chatsBadge = chatList.filter((c) => {
    const m = lastMsgs[c.id];
    return m && m.senderId && m.senderId !== uid && (m.createdAt || 0) > (seen[c.id] || 0);
  }).length;
  const callsBadge = Object.values(calls || {}).filter(
    (c) => c && c.kind === "verify" && c.code && !c.used
  ).length;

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
    <div
      className={"app-shell liquid tab-" + tab + (activeChat && tab === "chats" ? " has-chat" : "")}
      style={shellStyle}
    >
      {tab === "chats" && (
        <>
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
            onProfile={() => setViewUid(uid)}
            isAdmin={adminUid === uid}
            settings={settings}
            initialPay={payUid}
            onPayHandled={() => setPayUid(null)}
          />

          {activeChat ? (
            <ChatView
              key={activeChat.id}
              chat={activeChat}
              profile={profile}
              users={users}
              stickers={stickers}
              settings={settings}
              chats={chatList}
              onBack={() => setActiveChatId(null)}
              onOpenProfile={(id) => setViewUid(id)}
            />
          ) : (
            <div className="chat-placeholder">
              <div className="placeholder-brand">Desatka</div>
              <h2>Выбери чат</h2>
              <p>
                Нажми «＋», чтобы начать личную переписку, собрать группу, создать канал или бота.
                Подарки за Des — в разделе «Настройки → Подарки».
              </p>
            </div>
          )}
        </>
      )}

      {tab === "calls" && <CallsTab uid={uid} settings={settings} />}

      {tab === "settings" && (
        <SettingsScreen
          uid={uid}
          profile={profile}
          users={users}
          chats={chatList}
          settings={settings}
          security={security}
          sid={sid}
          isAdmin={adminUid === uid}
          onLogout={() => signOut(auth)}
          onShop={() => {
            setShopTo("");
            setShowShop(true);
          }}
          onOpenProfile={(id) => setViewUid(id)}
          onOpenCalls={() => setTab("calls")}
          onAdmin={() => setShowAdmin(true)}
        />
      )}

      {viewUid && (
        <ProfileView
          targetUid={viewUid}
          me={profile}
          users={users}
          onClose={() => setViewUid(null)}
          onOpenUid={(id) => setViewUid(id)}
          onGift={(id) => {
            setShopTo(id || "");
            setShowShop(true);
          }}
        />
      )}

      <BottomNav
        tab={tab}
        onChange={setTab}
        profile={profile}
        badges={{ calls: callsBadge, chats: chatsBadge }}
      />

      {showNewChat && (
        <NewChatModal
          profile={profile}
          users={users}
          onClose={() => setShowNewChat(false)}
          onCreated={(id) => {
            setShowNewChat(false);
            setTab("chats");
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
          initialRecipient={shopTo}
          onClose={() => {
            setShowShop(false);
            setShopTo("");
          }}
          onSent={(chatId) => {
            setShowShop(false);
            setShopTo("");
            setTab("chats");
            setActiveChatId(chatId);
          }}
        />
      )}
    </div>
  );
}
