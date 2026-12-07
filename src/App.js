import React, { useState, useEffect, useMemo, useRef } from 'react';
import { initializeApp, getApps, getApp } from 'firebase/app';
import { 
  getAuth, 
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  signOut, 
  onAuthStateChanged,
  sendPasswordResetEmail
} from 'firebase/auth';
import { 
  getDatabase, 
  ref, 
  onValue,
  set,
  update,
  push,
  remove
} from 'firebase/database';

import { 
  LayoutDashboard, 
  Wind, 
  LogOut, 
  Menu, 
  X, 
  Radio, 
  Download, 
  Printer, 
  AlertTriangle, 
  CheckCircle2, 
  HelpCircle, 
  Mail, 
  Lock, 
  FileText,
  Clock,
  ArrowLeft,
  KeyRound,
  Power,
  Save,
  Play,
  CalendarClock,
  ThermometerSun,
  Snowflake,
  Smile,
  Flame,
  Sparkles,
  UserPlus,
  Settings,
  Trash2,
  ShieldCheck,
  Pencil,
  Check,
  Calendar
} from 'lucide-react';

const getEnv = (key, fallback) => {
  try {
    if (typeof process !== 'undefined' && process.env && process.env[key]) {
      return process.env[key];
    }
  } catch (e) {}
  return fallback;
};

// >>> ADMIN EMAIL <<<
const ADMIN_EMAIL = "nasriahhanisnasaruddinzaky@gmail.com";

const RTDB_URL = "https://air-cooler-b6f0d-default-rtdb.asia-southeast1.firebasedatabase.app";

const firebaseConfig = {
  apiKey: getEnv('REACT_APP_FIREBASE_API_KEY', "AIzaSyA6WS5A-IdTN0aWoz2wDxg8XfD_RZ3cUWk"),
  authDomain: getEnv('REACT_APP_FIREBASE_AUTH_DOMAIN', "air-cooler-b6f0d.firebaseapp.com"),
  databaseURL: RTDB_URL,
  projectId: getEnv('REACT_APP_FIREBASE_PROJECT_ID', "air-cooler-b6f0d"),
  storageBucket: getEnv('REACT_APP_FIREBASE_STORAGE_BUCKET', "air-cooler-b6f0d.firebasestorage.app"),
  messagingSenderId: getEnv('REACT_APP_FIREBASE_MESSAGING_SENDER_ID', "653820155355"),
  appId: getEnv('REACT_APP_FIREBASE_APP_ID', "1:653820155355:web:13075c0efe1a5595bcc3fe"),
  measurementId: getEnv('REACT_APP_FIREBASE_MEASUREMENT_ID', "G-T0MC9WJX41")
};

// Primary App (handles current logged-in session)
const app = !getApps().some(a => a.name === '[DEFAULT]') ? initializeApp(firebaseConfig) : getApp();
const auth = getAuth(app);
const database = getDatabase(app, RTDB_URL);

// Secondary App (used by Admin to create new users without getting logged out)
const secondaryApp = !getApps().some(a => a.name === 'AdminUserCreator')
  ? initializeApp(firebaseConfig, 'AdminUserCreator')
  : getApp('AdminUserCreator');
const secondaryAuth = getAuth(secondaryApp);

const getTodayDateStr = () => new Date().toISOString().split('T')[0];

// Store DHT22 history every 60 seconds (ThingSpeak-style interval, not every second)
const DHT_STORE_INTERVAL_MS = 60000;

export default function App() {
  // Auth States
  const [currentUser, setCurrentUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [showForgotPassword, setShowForgotPassword] = useState(false);

  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loginSubmitting, setLoginSubmitting] = useState(false);

  const [resetEmail, setResetEmail] = useState('');
  const [resetStatus, setResetStatus] = useState({ type: '', message: '' });
  const [resetSubmitting, setResetSubmitting] = useState(false);

  // Navigation
  const [activeTab, setActiveTab] = useState('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Live Sensor Data
  const [sensorData, setSensorData] = useState({
    temperature: 0,
    humidity: 0,
    lastUpdated: 'Last saved (offline)'
  });
  const [hasLiveSensorUpdate, setHasLiveSensorUpdate] = useState(false);

  // Shared AC Control State
  const [acControl, setAcControl] = useState({
    power: false,
    targetTemp: 25,
    lastChangedBy: 'System',
    lastChangedByUid: '',
    lastChangedTimeStr: '-',
    manualOverrideDate: ''
  });

  // Hot-Temp Auto-ON Trigger State (turns Air Cooler ON when DHT22 temp >= thresholdTemp)
  const [hotTempTrigger, setHotTempTrigger] = useState({
    enabled: false,
    thresholdTemp: 30,
    updatedBy: ''
  });
  const [trigEnabledInput, setTrigEnabledInput] = useState(false);
  const [trigThresholdInput, setTrigThresholdInput] = useState(30);

  // Personal Profile & Preset State
  const [dbUserName, setDbUserName] = useState('');
  const [personalPreset, setPersonalPreset] = useState(25);
  const [tempInput, setTempInput] = useState(25);
  const [toastMsg, setToastMsg] = useState('');

  // Override Confirmation Modal State
  const [overrideModal, setOverrideModal] = useState({
    open: false,
    previousUser: '',
    previousTemp: 25,
    newTemp: 25,
    forcePowerOn: false
  });

  // Auto-ON Schedule State
  const [schedule, setSchedule] = useState({
    enabled: false,
    time: '16:30',
    targetTemp: 24,
    lastTriggeredDate: '',
    createdBy: ''
  });
  const [schedTimeInput, setSchedTimeInput] = useState('16:30');
  const [schedTempInput, setSchedTempInput] = useState(24);
  const [schedEnabledInput, setSchedEnabledInput] = useState(false);

  // Comfort Feedback State
  const [userFeedbackList, setUserFeedbackList] = useState([]);
  const [selectedSuggestedTemp, setSelectedSuggestedTemp] = useState(25);

  // Admin Settings States
  const [allUsers, setAllUsers] = useState([]);
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserPreset, setNewUserPreset] = useState(25);
  const [creatingUser, setCreatingUser] = useState(false);
  const [adminError, setAdminError] = useState('');

  // Admin Inline Edit Name States
  const [editingUid, setEditingUid] = useState(null);
  const [editingName, setEditingName] = useState('');

  // History, Stored DHT22 Readings & Activity Logs
  const [historyLogs, setHistoryLogs] = useState([]);
  const [storedDhtLogs, setStoredDhtLogs] = useState([]);
  const [selectedReportDate, setSelectedReportDate] = useState(getTodayDateStr());
  const [activityLogs, setActivityLogs] = useState([]);

  const lastStoredDhtMsRef = useRef(0);
  const initialSnapshotLoadedRef = useRef(false);
  const prevPowerRef = useRef(null);
  const lastLoggedIrKeyRef = useRef('');
  const hotTempTriggeredActiveRef = useRef(false);

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3500);
  };

  // Load Tailwind & Inter Font
  useEffect(() => {
    if (!document.getElementById('tailwind-cdn-loader')) {
      const script = document.createElement('script');
      script.id = 'tailwind-cdn-loader';
      script.src = 'https://cdn.tailwindcss.com';
      document.head.appendChild(script);
    }
    if (!document.getElementById('inter-font-loader')) {
      const link = document.createElement('link');
      link.id = 'inter-font-loader';
      link.rel = 'stylesheet';
      link.href = 'https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&display=swap';
      document.head.appendChild(link);
    }
  }, []);

  // Firebase Auth Listener
  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      setAuthLoading(false);
    });
    return () => unsubscribeAuth();
  }, []);

  const isAdmin = useMemo(() => {
    return currentUser?.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase();
  }, [currentUser]);

  const currentUserName = useMemo(() => {
    if (!currentUser) return 'User';
    return dbUserName || currentUser.displayName || currentUser.email?.split('@')[0] || 'User';
  }, [currentUser, dbUserName]);

  // Helper: Push simple plain-English log entry to Firebase
  const logActivity = async (message) => {
    const now = new Date();
    await push(ref(database, 'activityLogs'), {
      message,
      timestamp: now.toISOString(),
      timeStr: now.toLocaleString('en-GB', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      })
    });
  };

  // Persist live DHT22 readings into /sensorHistory every 60s after initial load (not on page refresh)
  useEffect(() => {
    if (!currentUser || !hasLiveSensorUpdate) return;
    if (sensorData.temperature === 0 && sensorData.humidity === 0) return;

    const nowMs = Date.now();
    if (nowMs - lastStoredDhtMsRef.current < DHT_STORE_INTERVAL_MS) return;
    lastStoredDhtMsRef.current = nowMs;

    const now = new Date(nowMs);
    const dateStr = now.toISOString().split('T')[0];
    const timeStr = now.toLocaleTimeString('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });

    push(ref(database, 'sensorHistory'), {
      date: dateStr,
      timeStr,
      timestamp: now.toISOString(),
      temperature: Number(sensorData.temperature),
      humidity: Number(sensorData.humidity)
    }).catch(() => {});
  }, [currentUser, hasLiveSensorUpdate, sensorData.temperature, sensorData.humidity]);

  // Listen to Shared RTDB
  useEffect(() => {
    if (!currentUser) return;
    initialSnapshotLoadedRef.current = false;
    setHasLiveSensorUpdate(false);

    const rootRef = ref(database);
    const unsubscribeData = onValue(rootRef, (snapshot) => {
      if (snapshot.exists()) {
        const val = snapshot.val();
        const temp = val.temperature !== undefined ? Number(val.temperature) : 0;
        const hum = val.humidity !== undefined ? Number(val.humidity) : 0;
        const liveTimeStr = new Date().toLocaleTimeString();

        if (!initialSnapshotLoadedRef.current) {
          initialSnapshotLoadedRef.current = true;
          lastStoredDhtMsRef.current = Date.now();

          let initialUpdatedLabel = val.lastSensorUpdate || '';
          if (!initialUpdatedLabel && val.sensorHistory) {
            const entries = Object.values(val.sensorHistory).sort(
              (a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0)
            );
            if (entries.length > 0 && entries[0].timeStr) {
              initialUpdatedLabel = `${entries[0].date || ''} ${entries[0].timeStr}`.trim();
            }
          }
          if (!initialUpdatedLabel) {
            initialUpdatedLabel = 'Last saved (offline)';
          }

          setSensorData({
            temperature: temp,
            humidity: hum,
            lastUpdated: initialUpdatedLabel
          });
        } else {
          setHasLiveSensorUpdate(true);
          setSensorData({
            temperature: temp,
            humidity: hum,
            lastUpdated: liveTimeStr
          });

          if (val.temperature !== undefined || val.humidity !== undefined) {
            update(ref(database), { lastSensorUpdate: liveTimeStr }).catch(() => {});
          }
        }

        setHistoryLogs((prev) => {
          const newEntry = {
            id: `read-${Date.now()}`,
            timestamp: new Date().toISOString(),
            timeStr: liveTimeStr,
            temperature: temp,
            humidity: hum
          };
          return [newEntry, ...prev.slice(0, 29)];
        });

        if (val.sensorHistory) {
          const dhtArr = Object.entries(val.sensorHistory)
            .map(([id, item]) => ({
              id,
              date: item.date || (item.timestamp ? item.timestamp.split('T')[0] : getTodayDateStr()),
              timeStr: item.timeStr || (item.timestamp ? new Date(item.timestamp).toLocaleTimeString() : '-'),
              timestamp: item.timestamp || '',
              temperature: Number(item.temperature ?? 0),
              humidity: Number(item.humidity ?? 0)
            }))
            .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
          setStoredDhtLogs(dhtArr);
        } else {
          setStoredDhtLogs([]);
        }

        if (val.acControl) {
          const remotePower = Boolean(val.acControl.power);
          const isIrChange =
            prevPowerRef.current !== null &&
            prevPowerRef.current !== remotePower &&
            val.acControl.lastChangedByUid === 'ir_remote';

          prevPowerRef.current = remotePower;

          if (isIrChange) {
            const irEventKey = `${remotePower ? 'ON' : 'OFF'}_${val.acControl.lastChangedAt || remotePower}`;
            if (lastLoggedIrKeyRef.current !== irEventKey) {
              lastLoggedIrKeyRef.current = irEventKey;
              setTimeout(() => {
                logActivity(`IR Remote has turned ${remotePower ? 'ON' : 'OFF'} the aircond.`);
              }, 0);
            }
          }

          setAcControl({
            power: remotePower,
            targetTemp: Number(val.acControl.targetTemp ?? 25),
            lastChangedBy: val.acControl.lastChangedBy || 'System',
            lastChangedByUid: val.acControl.lastChangedByUid || '',
            lastChangedTimeStr: val.acControl.lastChangedTimeStr || '-',
            manualOverrideDate: val.acControl.manualOverrideDate || ''
          });
        }

        if (val.hotTempTrigger) {
          const trig = {
            enabled: Boolean(val.hotTempTrigger.enabled),
            thresholdTemp: Number(val.hotTempTrigger.thresholdTemp ?? 30),
            updatedBy: val.hotTempTrigger.updatedBy || ''
          };
          setHotTempTrigger(trig);
          setTrigEnabledInput(trig.enabled);
          setTrigThresholdInput(trig.thresholdTemp);
        }

        if (val.schedule) {
          setSchedule(val.schedule);
          setSchedTimeInput(val.schedule.time || '16:30');
          setSchedTempInput(Number(val.schedule.targetTemp ?? 24));
          setSchedEnabledInput(Boolean(val.schedule.enabled));
        }

        if (val.users) {
          const userArray = Object.entries(val.users).map(([uid, u]) => ({
            uid,
            ...u,
            feedbackCount: u.feedback ? Object.keys(u.feedback).length : 0
          }));
          setAllUsers(userArray);
        } else {
          setAllUsers([]);
        }

        if (val.activityLogs) {
          const seen = new Set();
          const logsArr = Object.entries(val.activityLogs)
            .map(([id, item]) => ({ id, ...item }))
            .filter((item) => {
              const isIrLog =
                typeof item.message === 'string' &&
                item.message.startsWith('IR Remote has turned ');
              if (!isIrLog) return true;

              const key = `${item.message}__${item.timeStr || ''}`;
              if (seen.has(key)) return false;
              seen.add(key);
              return true;
            })
            .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
            .slice(0, 100);
          setActivityLogs(logsArr);
        } else {
          setActivityLogs([]);
        }
      }
    });

    // Listen to Personal User Data
    const userRef = ref(database, `users/${currentUser.uid}`);
    const unsubscribeUser = onValue(userRef, (snap) => {
      if (snap.exists()) {
        const uVal = snap.val();
        if (uVal.name) {
          setDbUserName(uVal.name);
        }
        if (uVal.presetTemp !== undefined) {
          setPersonalPreset(Number(uVal.presetTemp));
          setTempInput(Number(uVal.presetTemp));
        }
        if (uVal.feedback) {
          const list = Object.entries(uVal.feedback).map(([id, item]) => ({ id, ...item }));
          setUserFeedbackList(list.reverse());
        } else {
          setUserFeedbackList([]);
        }
      }
    });

    return () => {
      unsubscribeData();
      unsubscribeUser();
    };
  }, [currentUser]);

  // Hot-Temp Auto-ON Trigger Engine: When DHT22 temp reaches/exceeds thresholdTemp, turn Air Cooler ON
  useEffect(() => {
    if (!currentUser || !hotTempTrigger.enabled || !hasLiveSensorUpdate) {
      hotTempTriggeredActiveRef.current = false;
      return;
    }

    const roomTemp = Number(sensorData.temperature);
    const threshold = Number(hotTempTrigger.thresholdTemp);

    if (roomTemp < threshold) {
      hotTempTriggeredActiveRef.current = false;
      return;
    }

    if (roomTemp >= threshold && !acControl.power && !hotTempTriggeredActiveRef.current) {
      hotTempTriggeredActiveRef.current = true;
      const now = new Date();

      update(ref(database, 'acControl'), {
        power: true,
        lastChangedBy: `Auto-Cool (>=${threshold}°C)`,
        lastChangedByUid: 'hot_temp_trigger',
        lastChangedAt: now.toISOString(),
        lastChangedTimeStr: now.toLocaleTimeString(),
        manualOverrideDate: getTodayDateStr()
      });

      logActivity(
        `Auto-Cool turned ON the air cooler because DHT22 temp (${roomTemp}°C) reached ${threshold}°C.`
      );
      showToast(`Auto-Cool ON: DHT22 ${roomTemp}°C >= ${threshold}°C`);
    }
  }, [currentUser, hotTempTrigger, hasLiveSensorUpdate, sensorData.temperature, acControl.power]);

  // Available dates & filtered DHT22 logs for System Reports
  const availableDhtDates = useMemo(() => {
    const dates = new Set(storedDhtLogs.map((entry) => entry.date).filter(Boolean));
    dates.add(getTodayDateStr());
    return Array.from(dates).sort((a, b) => b.localeCompare(a));
  }, [storedDhtLogs]);

  const filteredDhtLogs = useMemo(() => {
    if (!selectedReportDate) return storedDhtLogs;
    return storedDhtLogs.filter((entry) => entry.date === selectedReportDate);
  }, [storedDhtLogs, selectedReportDate]);

  // ThingSpeak-style chronological series for the selected day
  const thingSpeakSeries = useMemo(() => {
    return [...filteredDhtLogs].reverse().slice(-24);
  }, [filteredDhtLogs]);

  const tsWidth = 640;
  const tsHeight = 190;
  const tsPadLeft = 40;
  const tsPadRight = 20;
  const tsPadTop = 24;
  const tsPadBottom = 30;

  const tsPlotData = useMemo(() => {
    if (thingSpeakSeries.length === 0) {
      return { tempPoints: [], humPoints: [], tempPolyline: '', humPolyline: '' };
    }

    const plotW = tsWidth - tsPadLeft - tsPadRight;
    const plotH = tsHeight - tsPadTop - tsPadBottom;

    const tempPoints = thingSpeakSeries.map((item, idx) => {
      const x =
        thingSpeakSeries.length === 1
          ? tsPadLeft + plotW / 2
          : tsPadLeft + (idx * plotW) / (thingSpeakSeries.length - 1);
      const clampedT = Math.min(Math.max(item.temperature, 10), 50);
      const y = tsPadTop + plotH - ((clampedT - 10) / 40) * plotH;
      return { x, y, val: item.temperature, timeStr: item.timeStr };
    });

    const humPoints = thingSpeakSeries.map((item, idx) => {
      const x =
        thingSpeakSeries.length === 1
          ? tsPadLeft + plotW / 2
          : tsPadLeft + (idx * plotW) / (thingSpeakSeries.length - 1);
      const clampedH = Math.min(Math.max(item.humidity, 0), 100);
      const y = tsPadTop + plotH - (clampedH / 100) * plotH;
      return { x, y, val: item.humidity, timeStr: item.timeStr };
    });

    return {
      tempPoints,
      humPoints,
      tempPolyline: tempPoints.map((p) => `${p.x},${p.y}`).join(' '),
      humPolyline: humPoints.map((p) => `${p.x},${p.y}`).join(' ')
    };
  }, [thingSpeakSeries]);

  // Auto-ON Schedule Engine
  useEffect(() => {
    if (!currentUser || !schedule.enabled || !schedule.time) return;

    const timer = setInterval(() => {
      const now = new Date();
      const today = getTodayDateStr();
      const currentHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

      if (schedule.lastTriggeredDate === today) return;
      if (acControl.manualOverrideDate === today) return;

      if (currentHHMM === schedule.time) {
        const timeStr = now.toLocaleTimeString();
        update(ref(database, 'acControl'), {
          power: true,
          targetTemp: Number(schedule.targetTemp),
          lastChangedBy: `Auto-Schedule (${schedule.createdBy || 'System'})`,
          lastChangedByUid: 'schedule',
          lastChangedAt: now.toISOString(),
          lastChangedTimeStr: timeStr
        });
        update(ref(database, 'schedule'), { lastTriggeredDate: today });
        logActivity(`Auto-ON schedule has turned ON the aircond at ${schedule.targetTemp}°C.`);
        showToast(`Auto-ON Schedule triggered: ${schedule.targetTemp}°C`);
      }
    }, 10000);

    return () => clearInterval(timer);
  }, [currentUser, schedule, acControl.manualOverrideDate]);

  // --- Admin: Create / Edit / Remove Household Member ---
  const handleAdminCreateUser = async (e) => {
    e.preventDefault();
    setAdminError('');
    setCreatingUser(true);
    try {
      const cred = await createUserWithEmailAndPassword(secondaryAuth, newUserEmail.trim(), newUserPassword);
      const displayName = newUserName.trim();
      await updateProfile(cred.user, { displayName });

      await set(ref(database, `users/${cred.user.uid}`), {
        name: displayName,
        email: newUserEmail.trim(),
        presetTemp: Number(newUserPreset),
        role: 'member',
        createdAt: new Date().toISOString()
      });

      await signOut(secondaryAuth);
      await logActivity(`${currentUserName} has added a new household member: ${displayName}.`);

      setNewUserName('');
      setNewUserEmail('');
      setNewUserPassword('');
      setNewUserPreset(25);
      showToast(`Household member "${displayName}" created!`);
    } catch (err) {
      setAdminError(err.message || 'Failed to create user.');
    } finally {
      setCreatingUser(false);
    }
  };

  const handleStartEditUser = (u) => {
    setEditingUid(u.uid);
    setEditingName(u.name || '');
  };

  const handleSaveEditUser = async (uid, oldName) => {
    const trimmed = editingName.trim();
    if (!trimmed) return;

    await update(ref(database, `users/${uid}`), { name: trimmed });

    if (uid === currentUser.uid) {
      setDbUserName(trimmed);
      try {
        await updateProfile(auth.currentUser, { displayName: trimmed });
      } catch (e) {}
    }

    await logActivity(`${currentUserName} has renamed "${oldName || 'Unnamed'}" to "${trimmed}".`);
    setEditingUid(null);
    setEditingName('');
    showToast(`Name updated to "${trimmed}"`);
  };

  const handleRemoveUserProfile = async (uid, name) => {
    if (!window.confirm(`Remove ${name}'s profile data from the household dashboard?`)) return;
    await remove(ref(database, `users/${uid}`));
    await logActivity(`${currentUserName} has removed ${name} from the household.`);
    showToast(`Removed ${name} from household list.`);
  };

  const handleClearLogs = async () => {
    if (!window.confirm('Clear all activity logs?')) return;
    await remove(ref(database, 'activityLogs'));
    showToast('Activity logs cleared.');
  };

  // --- AC Control Actions ---
  const commitTargetTempChange = async (newTemp, forcePowerOn = false, isOverride = false, prevUser = '') => {
    const now = new Date();
    const today = getTodayDateStr();
    const prevTemp = acControl.targetTemp;
    const nextPower = forcePowerOn ? true : acControl.power;

    const updates = {
      targetTemp: Number(newTemp),
      power: nextPower,
      lastChangedBy: currentUserName,
      lastChangedByUid: currentUser.uid,
      lastChangedAt: now.toISOString(),
      lastChangedTimeStr: now.toLocaleTimeString()
    };

    if (nextPower) {
      updates.manualOverrideDate = today;
    }

    await update(ref(database, 'acControl'), updates);

    if (isOverride) {
      await logActivity(`${currentUserName} has changed the temperature from ${prevTemp}°C (${prevUser}) to ${newTemp}°C.`);
    } else {
      await logActivity(`${currentUserName} has set the temperature to ${newTemp}°C.`);
    }
    showToast(`Target temperature updated to ${newTemp}°C`);
  };

  const requestTargetTempChange = (newTemp, forcePowerOn = false) => {
    const isAnotherUser =
      acControl.lastChangedByUid &&
      acControl.lastChangedByUid !== currentUser.uid &&
      acControl.lastChangedByUid !== 'schedule';

    if (isAnotherUser && Number(newTemp) !== Number(acControl.targetTemp)) {
      setOverrideModal({
        open: true,
        previousUser: acControl.lastChangedBy,
        previousTemp: acControl.targetTemp,
        newTemp: Number(newTemp),
        forcePowerOn
      });
    } else {
      commitTargetTempChange(newTemp, forcePowerOn, false, '');
    }
  };

  const handleTogglePower = async () => {
    const now = new Date();
    const today = getTodayDateStr();
    const nextPower = !acControl.power;

    const updates = {
      power: nextPower,
      lastChangedBy: currentUserName,
      lastChangedByUid: currentUser.uid,
      lastChangedAt: now.toISOString(),
      lastChangedTimeStr: now.toLocaleTimeString()
    };

    if (nextPower) {
      updates.manualOverrideDate = today;
    }

    await update(ref(database, 'acControl'), updates);
    await logActivity(`${currentUserName} has turned ${nextPower ? 'ON' : 'OFF'} the aircond.`);
    showToast(nextPower ? 'Aircond turned ON' : 'Aircond turned OFF');
  };

  const handleSavePreset = async () => {
    await update(ref(database, `users/${currentUser.uid}`), {
      name: currentUserName,
      email: currentUser.email,
      presetTemp: Number(tempInput)
    });
    setPersonalPreset(Number(tempInput));
    await logActivity(`${currentUserName} has saved their personal preset to ${tempInput}°C.`);
    showToast(`Personal preset saved: ${tempInput}°C`);
  };

  const handleApplyPreset = () => {
    requestTargetTempChange(personalPreset, true);
  };

  const handleSaveHotTempTrigger = async (e) => {
    e.preventDefault();
    hotTempTriggeredActiveRef.current = false;
    await set(ref(database, 'hotTempTrigger'), {
      enabled: trigEnabledInput,
      thresholdTemp: Number(trigThresholdInput),
      updatedBy: currentUserName
    });
    await logActivity(
      trigEnabledInput
        ? `${currentUserName} enabled Auto-Cool ON when room temp reaches ${trigThresholdInput}°C.`
        : `${currentUserName} disabled Auto-Cool ON trigger.`
    );
    showToast(
      trigEnabledInput
        ? `Auto-Cool ON saved (>= ${trigThresholdInput}°C)`
        : 'Auto-Cool ON disabled'
    );
  };

  const handleSaveSchedule = async (e) => {
    e.preventDefault();
    await set(ref(database, 'schedule'), {
      enabled: schedEnabledInput,
      time: schedTimeInput,
      targetTemp: Number(schedTempInput),
      lastTriggeredDate: '',
      createdBy: currentUserName
    });
    await update(ref(database, 'acControl'), {
      manualOverrideDate: ''
    });
    await logActivity(
      schedEnabledInput
        ? `${currentUserName} has set Auto-ON schedule for ${schedTimeInput} at ${schedTempInput}°C.`
        : `${currentUserName} has disabled the Auto-ON schedule.`
    );
    showToast(schedEnabledInput ? `Auto-ON scheduled for ${schedTimeInput} at ${schedTempInput}°C` : 'Auto-ON schedule disabled');
  };

  const handleComfortFeedback = async (rating) => {
    const setTemp = Number(acControl.targetTemp ?? 25);
    await push(ref(database, `users/${currentUser.uid}/feedback`), {
      rating,
      setTemp,
      timestamp: new Date().toISOString(),
      timeStr: new Date().toLocaleTimeString()
    });
    await logActivity(`${currentUserName} logged comfort feedback: "${rating}" at ${setTemp}°C.`);
    showToast(`Feedback recorded: "${rating}" at ${setTemp}°C`);
  };

  const comfortSuggestion = useMemo(() => {
    const comfortableEntries = userFeedbackList.filter(
      (f) => (f.rating === 'Comfortable' || f.rating === 'Selesa') && f.setTemp !== undefined
    );
    if (comfortableEntries.length < 2) return null;

    const temps = comfortableEntries
      .map((f) => Math.round(Number(f.setTemp)))
      .filter((t) => t >= 16 && t <= 30);

    if (temps.length < 2) return null;

    const minT = Math.min(...temps);
    const maxT = Math.max(...temps);
    const rangeValues = [];
    for (let t = minT; t <= maxT; t++) {
      rangeValues.push(t);
    }

    return { min: minT, max: maxT, count: temps.length, options: rangeValues };
  }, [userFeedbackList]);

  useEffect(() => {
    if (comfortSuggestion) {
      setSelectedSuggestedTemp(comfortSuggestion.min);
    }
  }, [comfortSuggestion]);

  // --- Auth Handlers ---
  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginError('');
    setLoginSubmitting(true);
    try {
      await signInWithEmailAndPassword(auth, loginEmail, loginPassword);
    } catch (err) {
      setLoginError(err.message || 'Authentication failed.');
    } finally {
      setLoginSubmitting(false);
    }
  };

  const handlePasswordReset = async (e) => {
    e.preventDefault();
    setResetStatus({ type: '', message: '' });
    setResetSubmitting(true);
    try {
      await sendPasswordResetEmail(auth, resetEmail);
      setResetStatus({ type: 'success', message: 'Password reset link sent!' });
      setTimeout(() => {
        setShowForgotPassword(false);
        setResetStatus({ type: '', message: '' });
      }, 3500);
    } catch (err) {
      setResetStatus({ type: 'error', message: err.message || 'Failed to send reset link.' });
    } finally {
      setResetSubmitting(false);
    }
  };

  const handleLogout = async () => {
    try { await signOut(auth); } catch (err) {}
  };

  // --- Charts ---
  const tempChartData = useMemo(() => {
    const maxTemp = 50;
    const current = Math.min(Math.max(sensorData.temperature, 0), maxTemp);
    const circumference = 2 * Math.PI * 36;
    let color = '#10b981';
    if (current > 32) color = '#f43f5e';
    else if (current > 27) color = '#f59e0b';
    return {
      strokeDasharray: `${(current / maxTemp) * circumference} ${circumference}`,
      color
    };
  }, [sensorData.temperature]);

  const humChartData = useMemo(() => {
    const maxHum = 100;
    const current = Math.min(Math.max(sensorData.humidity, 0), maxHum);
    const circumference = 2 * Math.PI * 36;
    let color = '#06b6d4';
    if (current > 85) color = '#3b82f6';
    else if (current < 40) color = '#eab308';
    return {
      strokeDasharray: `${(current / maxHum) * circumference} ${circumference}`,
      color
    };
  }, [sensorData.humidity]);

  const chartWidth = 500;
  const chartHeight = 150;
  const padBottom = 20;

  const points = useMemo(() => {
    if (historyLogs.length < 2) {
      return [
        { x: 30, y: chartHeight / 2, val: sensorData.temperature },
        { x: chartWidth - 30, y: chartHeight / 2, val: sensorData.temperature }
      ];
    }
    const sample = [...historyLogs].reverse().slice(-12);
    const minVal = Math.min(...sample.map((s) => s.temperature), 15);
    const maxVal = Math.max(...sample.map((s) => s.temperature), 45);
    const range = maxVal - minVal || 1;
    return sample.map((item, idx) => {
      const x = 30 + idx * ((chartWidth - 60) / Math.max(sample.length - 1, 1));
      const ratio = (item.temperature - minVal) / range;
      const y = (chartHeight - padBottom) - ratio * (chartHeight - padBottom - 25);
      return { x, y, val: item.temperature };
    });
  }, [historyLogs, sensorData.temperature]);

  const polylineStr = useMemo(() => points.map((p) => `${p.x},${p.y}`).join(' '), [points]);

  const handleExportActivityCSV = () => {
    if (activityLogs.length === 0) return;
    const headers = ['Time', 'Activity'];
    const rows = activityLogs.map((l) => [
      `"${l.timeStr || ''}"`,
      `"${l.message || ''}"`
    ]);
    const csv = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csv));
    link.setAttribute('download', `SmartAC_ActivityLog_${getTodayDateStr()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleExportDhtCSV = () => {
    if (filteredDhtLogs.length === 0) return;
    const headers = ['Date', 'Time', 'Temperature (°C)', 'Humidity (%)'];
    const rows = filteredDhtLogs.map((r) => [
      `"${r.date}"`,
      `"${r.timeStr}"`,
      `"${r.temperature}"`,
      `"${r.humidity}"`
    ]);
    const csv = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csv));
    link.setAttribute('download', `DHT22_Readings_${selectedReportDate || 'All'}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center text-white p-4">
        <div className="w-12 h-12 rounded-2xl bg-cyan-600 flex items-center justify-center mb-4 animate-bounce">
          <Wind size={26} className="text-white" />
        </div>
        <p className="text-xs text-slate-400 font-medium">Connecting to Smart AC Cloud...</p>
      </div>
    );
  }

  // --- LOGIN SCREEN ---
  if (!currentUser) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 flex items-center justify-center p-4 font-sans text-slate-200">
        <div className="max-w-md w-full bg-slate-900/90 backdrop-blur-xl border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl">
          <div className="flex flex-col items-center text-center mb-6">
            <div className="w-14 h-14 rounded-2xl bg-cyan-700/80 border border-cyan-400/40 flex items-center justify-center mb-3">
              {showForgotPassword ? <KeyRound size={28} /> : <Wind size={30} />}
            </div>
            <h1 className="text-2xl font-bold text-white">
              SMART AC <span className="text-cyan-400">HOME</span>
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              {showForgotPassword ? 'Reset Account Password' : 'Household Member Login'}
            </p>
          </div>

          {showForgotPassword ? (
            <form onSubmit={handlePasswordReset} className="space-y-4">
              {resetStatus.message && (
                <div className={`p-3 rounded-xl text-xs ${resetStatus.type === 'success' ? 'bg-emerald-950 text-emerald-300' : 'bg-rose-950 text-rose-300'}`}>
                  {resetStatus.message}
                </div>
              )}
              <input
                type="email"
                required
                placeholder="Registered Email"
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                className="w-full px-4 py-2.5 bg-slate-950/60 border border-slate-700 rounded-xl text-xs text-white"
              />
              <button type="submit" disabled={resetSubmitting} className="w-full py-2.5 bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold rounded-xl">
                {resetSubmitting ? 'Sending...' : 'Send Reset Link'}
              </button>
              <button type="button" onClick={() => setShowForgotPassword(false)} className="w-full py-2 bg-slate-800 text-slate-300 text-xs rounded-xl flex items-center justify-center gap-1">
                <ArrowLeft size={14} /> Back to Sign In
              </button>
            </form>
          ) : (
            <form onSubmit={handleLogin} className="space-y-4">
              {loginError && (
                <div className="p-3 bg-rose-950/60 border border-rose-800 rounded-xl text-rose-300 text-xs flex items-center gap-2">
                  <AlertTriangle size={15} /> <span>{loginError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Email Address</label>
                <div className="relative">
                  <Mail size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
                  <input
                    type="email"
                    required
                    placeholder="user1@home.com"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-950/60 border border-slate-700 rounded-xl text-xs text-white"
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-300">Password</label>
                  <button type="button" onClick={() => setShowForgotPassword(true)} className="text-[11px] text-cyan-400">
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
                  <input
                    type="password"
                    required
                    placeholder="••••••••"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-950/60 border border-slate-700 rounded-xl text-xs text-white"
                  />
                </div>
              </div>

              <button type="submit" disabled={loginSubmitting} className="w-full py-2.5 bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold rounded-xl">
                {loginSubmitting ? 'Signing In...' : 'Sign In'}
              </button>

              <p className="text-[11px] text-slate-500 text-center pt-2">
                Need an account? Ask the Home Admin to add you in Admin Settings.
              </p>
            </form>
          )}
        </div>
      </div>
    );
  }

  const navItems = [
    { id: 'dashboard', label: 'Shared Dashboard', icon: LayoutDashboard },
    { id: 'logs', label: 'Activity Logs', icon: Clock },
    { id: 'reports', label: 'Reports & Export', icon: FileText },
    ...(isAdmin ? [{ id: 'admin', label: 'Admin Settings', icon: Settings }] : []),
    { id: 'help', label: 'Hardware Wiring', icon: HelpCircle }
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex font-sans text-slate-800 relative overflow-x-hidden">
      {/* Toast Notification (Positioned above static bottom bar) */}
      {toastMsg && (
        <div className="fixed bottom-28 sm:bottom-16 right-5 z-50 bg-slate-900 text-white px-4 py-3 rounded-2xl shadow-xl border border-slate-700 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 size={16} className="text-emerald-400" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Override Confirmation Modal */}
      {overrideModal.open && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center shrink-0">
                <AlertTriangle size={22} />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900">Confirm Temperature Override</h3>
                <p className="text-xs text-slate-500">Shared Aircond Unit Control</p>
              </div>
            </div>

            <p className="text-sm text-slate-700 bg-slate-50 p-4 rounded-2xl border border-slate-200 leading-relaxed">
              <strong>{overrideModal.previousUser}</strong> has set the temperature to{' '}
              <strong className="text-amber-600">{overrideModal.previousTemp}°C</strong>. Do you want to change it to{' '}
              <strong className="text-cyan-600">{overrideModal.newTemp}°C</strong>?
            </p>
            <p className="text-[11px] text-slate-400">
              Note: {overrideModal.previousUser}&apos;s personal preset will remain unchanged.
            </p>

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setOverrideModal({ ...overrideModal, open: false })}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  commitTargetTempChange(overrideModal.newTemp, overrideModal.forcePowerOn, true, overrideModal.previousUser);
                  setOverrideModal({ ...overrideModal, open: false });
                }}
                className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-cyan-600 hover:bg-cyan-500 shadow-md"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}

      {mobileMenuOpen && (
        <div onClick={() => setMobileMenuOpen(false)} className="fixed inset-0 bg-slate-950/70 z-40 md:hidden" />
      )}

      {/* Sidebar */}
      <aside className={`fixed md:static inset-y-0 left-0 z-40 w-64 bg-slate-900 text-slate-300 flex flex-col shrink-0 border-r border-slate-800 transition-transform ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}`}>
        <div className="p-5 flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-cyan-700 flex items-center justify-center">
              <Wind size={22} className="text-white" />
            </div>
            <div>
              <h1 className="text-base font-bold text-white">SMART <span className="text-cyan-400">AC</span></h1>
              <p className="text-[10px] text-slate-400">Shared Home Control</p>
            </div>
          </div>
          <button onClick={() => setMobileMenuOpen(false)} className="md:hidden p-1 text-slate-400"><X size={20} /></button>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => { setActiveTab(item.id); setMobileMenuOpen(false); }}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition ${
                  activeTab === item.id ? 'bg-cyan-700 text-white' : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                }`}
              >
                <Icon size={17} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3.5 border-t border-slate-800 bg-slate-950/50 flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full bg-cyan-700 text-white flex items-center justify-center font-bold text-xs uppercase shrink-0">
              {currentUserName.slice(0, 2)}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-white truncate flex items-center gap-1">
                {currentUserName}
                {isAdmin && <ShieldCheck size={12} className="text-cyan-400 shrink-0" />}
              </p>
              <p className="text-[10px] text-slate-400 truncate">{currentUser.email}</p>
            </div>
          </div>
          <button onClick={handleLogout} className="p-1.5 text-slate-400 hover:text-rose-400"><LogOut size={15} /></button>
        </div>
      </aside>

      {/* Main Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 px-4 md:px-6 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <button onClick={() => setMobileMenuOpen(true)} className="md:hidden p-2 text-slate-600"><Menu size={20} /></button>
            <span className="text-xs font-bold text-slate-800 capitalize">
              {activeTab === 'admin' ? 'Admin Settings' : activeTab === 'logs' ? 'Activity Logs' : activeTab}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-1.5 px-3 py-1 bg-cyan-50 border border-cyan-200 rounded-full text-[11px] font-bold text-cyan-800">
              <Radio size={12} className="animate-pulse" /> LIVE SYNC
            </div>
            <button onClick={handleLogout} className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100">
              <LogOut size={14} /> <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-4 sm:p-6 md:p-8 pb-32 sm:pb-20">
          {/* TAB: DASHBOARD */}
          {activeTab === 'dashboard' && (
            <div className="max-w-6xl mx-auto space-y-6">
              {/* Shared AC Status & Control */}
              <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-100">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-600">Shared Home Aircond</span>
                    <h2 className="text-xl font-extrabold text-slate-900 mt-0.5">Live Status &amp; Control</h2>
                    <p className="text-xs text-slate-500 mt-1">
                      Last changed by <strong className="text-slate-800">{acControl.lastChangedBy}</strong> at{' '}
                      <span className="font-mono text-slate-700">{acControl.lastChangedTimeStr}</span>
                    </p>
                  </div>

                  <button
                    onClick={handleTogglePower}
                    className={`px-6 py-3 rounded-2xl text-sm font-extrabold flex items-center justify-center gap-2 shadow-md transition ${
                      acControl.power ? 'bg-emerald-600 hover:bg-emerald-500 text-white' : 'bg-slate-200 hover:bg-slate-300 text-slate-700'
                    }`}
                  >
                    <Power size={18} />
                    <span>{acControl.power ? 'AIRCOND ON' : 'AIRCOND OFF'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-5">
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                    <span className="text-[11px] font-bold uppercase text-slate-400">Room Temperature (Sensor)</span>
                    <p className="text-3xl font-black text-amber-600 font-mono mt-1">{sensorData.temperature}°C</p>
                  </div>
                  <div className="p-4 rounded-2xl bg-cyan-50/70 border border-cyan-200">
                    <span className="text-[11px] font-bold uppercase text-cyan-700">Target Temperature</span>
                    <p className="text-3xl font-black text-cyan-800 font-mono mt-1">{acControl.targetTemp}°C</p>
                  </div>
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                    <span className="text-[11px] font-bold uppercase text-slate-400">Room Humidity</span>
                    <p className="text-3xl font-black text-blue-600 font-mono mt-1">{sensorData.humidity}%</p>
                  </div>
                </div>
              </div>

              {/* Personal Preset & Auto-ON Schedule */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 min-w-0">
                <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm space-y-4 min-w-0">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-base font-extrabold text-slate-900">Personal Temperature Preset</h3>
                      <p className="text-xs text-slate-500">Saved privately to {currentUserName}&apos;s account</p>
                    </div>
                    <span className="px-3 py-1 rounded-full bg-cyan-50 border border-cyan-200 text-xs font-bold text-cyan-800">
                      Saved: {personalPreset}°C
                    </span>
                  </div>

                  <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-600">Select Temperature (16°C – 30°C)</span>
                      <span className="text-xl font-black font-mono text-slate-900">{tempInput}°C</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setTempInput((prev) => Math.max(16, prev - 1))}
                        disabled={tempInput <= 16}
                        className="w-9 h-9 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 active:bg-slate-200 text-slate-800 font-black text-lg flex items-center justify-center shrink-0 transition disabled:opacity-40"
                      >
                        −
                      </button>
                      <input
                        type="range"
                        min="16"
                        max="30"
                        value={tempInput}
                        onChange={(e) => setTempInput(Number(e.target.value))}
                        className="w-full accent-cyan-600 cursor-pointer"
                      />
                      <button
                        type="button"
                        onClick={() => setTempInput((prev) => Math.min(30, prev + 1))}
                        disabled={tempInput >= 30}
                        className="w-9 h-9 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 active:bg-slate-200 text-slate-800 font-black text-lg flex items-center justify-center shrink-0 transition disabled:opacity-40"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <button onClick={handleSavePreset} className="py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-2 transition">
                      <Save size={15} /> Save Preset ({tempInput}°C)
                    </button>
                    <button onClick={handleApplyPreset} className="py-2.5 px-4 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold flex items-center justify-center gap-2 transition shadow-sm">
                      <Play size={15} /> Apply Preset ({personalPreset}°C)
                    </button>
                  </div>
                </div>

                {/* Auto-ON Schedule */}
                <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm space-y-4 min-w-0">
                  <div className="flex items-center gap-2">
                    <CalendarClock size={20} className="text-cyan-600 shrink-0" />
                    <div>
                      <h3 className="text-base font-extrabold text-slate-900">Auto-ON Schedule</h3>
                      <p className="text-xs text-slate-500">Set time and temperature for automatic ON</p>
                    </div>
                  </div>

                  <form onSubmit={handleSaveSchedule} className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0">
                      <div className="min-w-0 overflow-hidden">
                        <label className="block text-[11px] font-bold text-slate-500 mb-1">Start Time</label>
                        <div className="flex items-center justify-center w-full min-h-[42px] px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl box-border">
                          <input
                            type="time"
                            value={schedTimeInput}
                            onChange={(e) => setSchedTimeInput(e.target.value)}
                            style={{ width: 'auto', maxWidth: '100%' }}
                            className="bg-transparent text-xs font-bold text-slate-800 text-center focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="min-w-0 overflow-hidden">
                        <label className="block text-[11px] font-bold text-slate-500 mb-1">Target Temp (°C)</label>
                        <div className="flex items-center justify-between w-full min-h-[42px] px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl box-border">
                          <button
                            type="button"
                            onClick={() => setSchedTempInput((prev) => Math.max(16, prev - 1))}
                            disabled={schedTempInput <= 16}
                            className="w-7 h-7 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 active:bg-slate-200 text-slate-800 font-black text-sm flex items-center justify-center shrink-0 disabled:opacity-40"
                          >
                            −
                          </button>
                          <span className="font-mono text-sm font-black text-slate-900 text-center px-1">
                            {schedTempInput}°C
                          </span>
                          <button
                            type="button"
                            onClick={() => setSchedTempInput((prev) => Math.min(30, prev + 1))}
                            disabled={schedTempInput >= 30}
                            className="w-7 h-7 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 active:bg-slate-200 text-slate-800 font-black text-sm flex items-center justify-center shrink-0 disabled:opacity-40"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                        <input type="checkbox" checked={schedEnabledInput} onChange={(e) => setSchedEnabledInput(e.target.checked)} className="w-4 h-4 accent-cyan-600 rounded" />
                        Enable Daily Auto-ON
                      </label>
                      <button type="submit" className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold rounded-xl shrink-0">
                        Save Schedule
                      </button>
                    </div>
                  </form>
                </div>
              </div>

              {/* Single Hot-Temp Auto-ON Trigger */}
              <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <ThermometerSun size={20} className="text-amber-500 shrink-0" />
                    <div>
                      <h3 className="text-base font-extrabold text-slate-900">Hot-Temp Auto-ON</h3>
                      <p className="text-xs text-slate-500">
                        Turn air cooler ON automatically when room sensor reaches your selected temperature (Current: <strong>{sensorData.temperature}°C</strong>)
                      </p>
                    </div>
                  </div>
                  <span className={`px-3 py-1 rounded-full text-xs font-bold border self-start sm:self-auto ${
                    hotTempTrigger.enabled
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      : 'bg-slate-100 border-slate-200 text-slate-500'
                  }`}>
                    {hotTempTrigger.enabled ? `Active (${hotTempTrigger.thresholdTemp}°C)` : 'Disabled'}
                  </span>
                </div>

                <form onSubmit={handleSaveHotTempTrigger} className="space-y-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">Turn ON Air Cooler At Room Temp (°C)</label>
                    <div className="flex items-center justify-between w-full min-h-[44px] px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl box-border">
                      <button
                        type="button"
                        onClick={() => setTrigThresholdInput((prev) => Math.max(20, prev - 1))}
                        disabled={trigThresholdInput <= 20}
                        className="w-8 h-8 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 active:bg-slate-200 text-slate-800 font-black text-base flex items-center justify-center shrink-0 disabled:opacity-40"
                      >
                        −
                      </button>
                      <span className="font-mono text-base font-black text-slate-900 text-center">
                        {trigThresholdInput}°C
                      </span>
                      <button
                        type="button"
                        onClick={() => setTrigThresholdInput((prev) => Math.min(40, prev + 1))}
                        disabled={trigThresholdInput >= 40}
                        className="w-8 h-8 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 active:bg-slate-200 text-slate-800 font-black text-base flex items-center justify-center shrink-0 disabled:opacity-40"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={trigEnabledInput}
                        onChange={(e) => setTrigEnabledInput(e.target.checked)}
                        className="w-4 h-4 accent-cyan-600 rounded"
                      />
                      Enable Hot-Temp Auto-ON
                    </label>
                    <button type="submit" className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold rounded-xl shrink-0">
                      Save
                    </button>
                  </div>
                </form>
              </div>

              {/* Comfort Feedback & Personal Range Suggestion */}
              <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm space-y-5">
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">Comfort Feedback</h3>
                  <p className="text-xs text-slate-500">
                    Record your current comfort level at the set AC temperature ({acControl.targetTemp}°C) for personal temperature suggestions.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <button
                    onClick={() => handleComfortFeedback('Too Cold')}
                    className="p-4 rounded-2xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-800 font-bold text-xs flex items-center justify-center gap-2 transition"
                  >
                    <Snowflake size={18} /> Too Cold
                  </button>
                  <button
                    onClick={() => handleComfortFeedback('Comfortable')}
                    className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold text-xs flex items-center justify-center gap-2 transition"
                  >
                    <Smile size={18} /> Comfortable
                  </button>
                  <button
                    onClick={() => handleComfortFeedback('Too Hot')}
                    className="p-4 rounded-2xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-800 font-bold text-xs flex items-center justify-center gap-2 transition"
                  >
                    <Flame size={18} /> Too Hot
                  </button>
                </div>

                {comfortSuggestion ? (
                  <div className="p-4 rounded-2xl bg-gradient-to-r from-cyan-50 to-emerald-50 border border-cyan-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-white text-cyan-600 flex items-center justify-center shadow-sm shrink-0">
                        <Sparkles size={20} />
                      </div>
                      <div>
                        <p className="text-sm font-extrabold text-slate-900">
                          Your suggested comfort range is {comfortSuggestion.min}–{comfortSuggestion.max}°C.
                        </p>
                        <p className="text-[11px] text-slate-600">
                          Based on {comfortSuggestion.count} &quot;Comfortable&quot; sessions logged under your account.
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <select
                        value={selectedSuggestedTemp}
                        onChange={(e) => setSelectedSuggestedTemp(Number(e.target.value))}
                        className="px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800"
                      >
                        {comfortSuggestion.options.map((t) => (
                          <option key={t} value={t}>{t}°C</option>
                        ))}
                      </select>
                      <button
                        onClick={() => requestTargetTempChange(selectedSuggestedTemp, true)}
                        className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold rounded-xl shadow-sm"
                      >
                        Apply Preset
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 italic">
                    Mark &quot;Comfortable&quot; at least 2 times to generate your personal comfort range suggestion.
                  </p>
                )}
              </div>

              {/* Pie Gauges */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-400">DHT22 Sensor</span>
                    <h3 className="text-base font-extrabold text-slate-800">Temperature Gauge</h3>
                    <p className="text-xs text-slate-500 mt-1">Updated: {sensorData.lastUpdated}</p>
                  </div>
                  <div className="relative w-28 h-28 flex items-center justify-center">
                    <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                      <circle cx="50" cy="50" r="36" fill="transparent" stroke="#f1f5f9" strokeWidth="14" />
                      <circle cx="50" cy="50" r="36" fill="transparent" stroke={tempChartData.color} strokeWidth="14" strokeDasharray={tempChartData.strokeDasharray} strokeLinecap="round" />
                    </svg>
                    <span className="absolute text-lg font-black font-mono">{sensorData.temperature}°</span>
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-400">DHT22 Sensor</span>
                    <h3 className="text-base font-extrabold text-slate-800">Humidity Gauge</h3>
                    <p className="text-xs text-slate-500 mt-1">Updated: {sensorData.lastUpdated}</p>
                  </div>
                  <div className="relative w-28 h-28 flex items-center justify-center">
                    <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                      <circle cx="50" cy="50" r="36" fill="transparent" stroke="#f1f5f9" strokeWidth="14" />
                      <circle cx="50" cy="50" r="36" fill="transparent" stroke={humChartData.color} strokeWidth="14" strokeDasharray={humChartData.strokeDasharray} strokeLinecap="round" />
                    </svg>
                    <span className="absolute text-lg font-black font-mono">{sensorData.humidity}%</span>
                  </div>
                </div>
              </div>

              {/* Trend Chart */}
              <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm">
                <h3 className="text-sm font-bold text-slate-900 mb-3">TEMPERATURE STREAM OVERVIEW</h3>
                <div className="h-40 w-full">
                  <svg viewBox={`0 0 ${chartWidth} ${chartHeight}`} className="w-full h-full overflow-visible">
                    <polyline fill="none" stroke="#0891b2" strokeWidth="3" points={polylineStr} />
                    {points.map((pt, idx) => (
                      <g key={idx}>
                        <circle cx={pt.x} cy={pt.y} r="4" fill="#0891b2" stroke="#fff" strokeWidth="2" />
                        <text x={pt.x} y={pt.y - 10} textAnchor="middle" fontSize="10" fontWeight="bold" fill="#0e7490">{pt.val}°C</text>
                      </g>
                    ))}
                  </svg>
                </div>
              </div>
            </div>
          )}

          {/* TAB: ACTIVITY LOGS */}
          {activeTab === 'logs' && (
            <div className="max-w-5xl mx-auto space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-extrabold text-slate-900">Activity Logs</h2>
                  <p className="text-xs text-slate-500">Live record of all aircond actions by household members</p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={handleExportActivityCSV}
                    disabled={activityLogs.length === 0}
                    className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl text-xs font-bold flex items-center gap-2 disabled:opacity-40"
                  >
                    <Download size={14} /> Export CSV
                  </button>
                  {isAdmin && (
                    <button
                      onClick={handleClearLogs}
                      disabled={activityLogs.length === 0}
                      className="px-4 py-2 bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 rounded-xl text-xs font-bold flex items-center gap-1.5 disabled:opacity-40"
                    >
                      <Trash2 size={14} /> Clear Logs
                    </button>
                  )}
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-3xl shadow-sm overflow-hidden">
                {activityLogs.length === 0 ? (
                  <p className="py-12 text-center text-xs text-slate-400">
                    No activity recorded yet. Turn ON the aircond or change a temperature to see logs here.
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {activityLogs.map((log) => (
                      <li key={log.id} className="px-5 py-3.5 hover:bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs">
                        <span className="text-slate-800 font-medium">{log.message}</span>
                        <span className="font-mono text-[11px] text-slate-400 shrink-0">{log.timeStr}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          {/* TAB: ADMIN SETTINGS (ADMIN ONLY) */}
          {activeTab === 'admin' && isAdmin && (
            <div className="max-w-5xl mx-auto space-y-6">
              <div>
                <h2 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
                  <ShieldCheck size={22} className="text-cyan-600" />
                  Admin Settings — Household Member Management
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Create individual accounts for User 1, User 2, or rename existing members.
                </p>
              </div>

              {/* Add New Member Form */}
              <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm">
                <h3 className="text-sm font-extrabold text-slate-900 mb-4 flex items-center gap-2">
                  <UserPlus size={17} className="text-cyan-600" /> Add New Household Member
                </h3>

                {adminError && (
                  <div className="p-3 mb-4 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs flex items-center gap-2">
                    <AlertTriangle size={15} /> <span>{adminError}</span>
                  </div>
                )}

                <form onSubmit={handleAdminCreateUser} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">Display Name</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g., User 1"
                      value={newUserName}
                      onChange={(e) => setNewUserName(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">Email Address</label>
                    <input
                      type="email"
                      required
                      placeholder="user1@home.com"
                      value={newUserEmail}
                      onChange={(e) => setNewUserEmail(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">Password (min 6 chars)</label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      placeholder="••••••"
                      value={newUserPassword}
                      onChange={(e) => setNewUserPassword(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">Initial Preset (°C)</label>
                    <input
                      type="number"
                      min="16"
                      max="30"
                      required
                      value={newUserPreset}
                      onChange={(e) => setNewUserPreset(Number(e.target.value))}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                    />
                  </div>

                  <div className="sm:col-span-2 lg:col-span-4 flex justify-end">
                    <button
                      type="submit"
                      disabled={creatingUser}
                      className="px-6 py-2.5 bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold rounded-xl shadow-sm flex items-center gap-2 disabled:opacity-50"
                    >
                      <UserPlus size={15} />
                      <span>{creatingUser ? 'Creating Account...' : 'Add Household Member'}</span>
                    </button>
                  </div>
                </form>
              </div>

              {/* Registered Household Members Table */}
              <div className="bg-white border border-slate-200 rounded-3xl shadow-sm overflow-x-auto">
                <div className="p-5 border-b border-slate-100 flex items-center justify-between">
                  <h3 className="text-sm font-extrabold text-slate-900">Registered Household Members ({allUsers.length})</h3>
                </div>
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b text-slate-500 font-bold">
                    <tr>
                      <th className="py-3 px-4">NAME</th>
                      <th className="py-3 px-4">EMAIL</th>
                      <th className="py-3 px-4">SAVED PRESET</th>
                      <th className="py-3 px-4">FEEDBACK LOGS</th>
                      <th className="py-3 px-4 text-right">ACTION</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {allUsers.length === 0 ? (
                      <tr>
                        <td colSpan="5" className="py-8 text-center text-slate-400">
                          No household members added yet. Use the form above to add User 1 and User 2.
                        </td>
                      </tr>
                    ) : (
                      allUsers.map((u) => (
                        <tr key={u.uid} className="hover:bg-slate-50">
                          <td className="py-3 px-4 font-bold text-slate-900">
                            {editingUid === u.uid ? (
                              <input
                                type="text"
                                value={editingName}
                                onChange={(e) => setEditingName(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') handleSaveEditUser(u.uid, u.name);
                                  if (e.key === 'Escape') setEditingUid(null);
                                }}
                                autoFocus
                                className="px-2.5 py-1.5 bg-white border border-cyan-500 rounded-lg text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-cyan-200 w-44"
                              />
                            ) : (
                              u.name || 'Unnamed'
                            )}
                          </td>
                          <td className="py-3 px-4 text-slate-600">{u.email}</td>
                          <td className="py-3 px-4 font-mono font-bold text-cyan-700">{u.presetTemp ?? 25}°C</td>
                          <td className="py-3 px-4 text-slate-600">{u.feedbackCount} entries</td>
                          <td className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {editingUid === u.uid ? (
                                <>
                                  <button
                                    onClick={() => handleSaveEditUser(u.uid, u.name)}
                                    className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-lg transition"
                                    title="Save Name"
                                  >
                                    <Check size={15} />
                                  </button>
                                  <button
                                    onClick={() => setEditingUid(null)}
                                    className="p-1.5 text-slate-400 hover:bg-slate-100 rounded-lg transition"
                                    title="Cancel"
                                  >
                                    <X size={15} />
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    onClick={() => handleStartEditUser(u)}
                                    className="p-1.5 text-cyan-600 hover:bg-cyan-50 rounded-lg transition"
                                    title="Edit Name"
                                  >
                                    <Pencil size={15} />
                                  </button>
                                  {u.uid !== currentUser.uid && (
                                    <button
                                      onClick={() => handleRemoveUserProfile(u.uid, u.name || u.email)}
                                      className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg transition"
                                      title="Remove Profile"
                                    >
                                      <Trash2 size={15} />
                                    </button>
                                  )}
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB: REPORTS */}
          {activeTab === 'reports' && (
            <div className="max-w-5xl mx-auto space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-extrabold text-slate-900">System Reports</h2>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleExportDhtCSV}
                    disabled={filteredDhtLogs.length === 0}
                    className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 disabled:opacity-40"
                  >
                    <Download size={14} /> Export Day CSV
                  </button>
                  <button onClick={() => window.print()} className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5">
                    <Printer size={14} /> Print
                  </button>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-6 text-xs grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                <p><strong>Database URL:</strong> {RTDB_URL}</p>
                <p><strong>Current User:</strong> {currentUserName} ({currentUser.email})</p>
                <p><strong>Role:</strong> {isAdmin ? 'Admin' : 'Household Member'}</p>
                <p><strong>Personal Preset:</strong> {personalPreset}°C</p>
                <p><strong>Total Comfort Feedback Logged:</strong> {userFeedbackList.length}</p>
                <p><strong>Total Stored DHT22 Readings:</strong> {storedDhtLogs.length}</p>
              </div>

              {/* Day Selector & ThingSpeak-Style Channel Graph */}
              <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                  <div className="flex items-center gap-2.5">
                    <Calendar size={18} className="text-cyan-600" />
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900">Channel Graph — {selectedReportDate}</h3>
                      <p className="text-xs text-slate-500">Logged at 60-second interval</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="date"
                      value={selectedReportDate}
                      onChange={(e) => setSelectedReportDate(e.target.value)}
                      className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800"
                    />
                    <select
                      value={selectedReportDate}
                      onChange={(e) => setSelectedReportDate(e.target.value)}
                      className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800"
                    >
                      {availableDhtDates.map((d) => (
                        <option key={d} value={d}>{d}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Legend */}
                <div className="flex flex-wrap items-center gap-5 text-xs font-semibold">
                  <span className="flex items-center gap-2 text-amber-700">
                    <span className="w-3 h-3 rounded-full bg-amber-500 inline-block" /> Temperature (°C, 10–50°C scale)
                  </span>
                  <span className="flex items-center gap-2 text-sky-700">
                    <span className="w-3 h-3 rounded-full bg-sky-500 inline-block" /> Humidity (% RH, 0–100% scale)
                  </span>
                </div>

                {/* ThingSpeak-style SVG Chart */}
                <div className="w-full bg-slate-50/70 border border-slate-200 rounded-2xl p-3">
                  {thingSpeakSeries.length === 0 ? (
                    <div className="h-44 flex items-center justify-center text-xs text-slate-400">
                      No stored readings for {selectedReportDate} yet. Readings save every 60 seconds.
                    </div>
                  ) : (
                    <svg viewBox={`0 0 ${tsWidth} ${tsHeight}`} className="w-full h-52 overflow-visible">
                      {/* Horizontal grid lines */}
                      {[0, 0.25, 0.5, 0.75, 1].map((ratio, i) => {
                        const y = tsPadTop + (tsHeight - tsPadTop - tsPadBottom) * ratio;
                        const labelTemp = Math.round(50 - ratio * 40);
                        return (
                          <g key={i}>
                            <line
                              x1={tsPadLeft}
                              y1={y}
                              x2={tsWidth - tsPadRight}
                              y2={y}
                              stroke="#e2e8f0"
                              strokeDasharray="4 4"
                            />
                            <text x={tsPadLeft - 8} y={y + 4} textAnchor="end" fontSize="10" fill="#64748b">
                              {labelTemp}°
                            </text>
                          </g>
                        );
                      })}

                      {/* Humidity line */}
                      {tsPlotData.humPoints.length > 1 && (
                        <polyline
                          fill="none"
                          stroke="#0ea5e9"
                          strokeWidth="2.2"
                          points={tsPlotData.humPolyline}
                        />
                      )}
                      {tsPlotData.humPoints.map((pt, idx) => (
                        <circle
                          key={`h-${idx}`}
                          cx={pt.x}
                          cy={pt.y}
                          r="3.5"
                          fill="#0ea5e9"
                          stroke="#ffffff"
                          strokeWidth="1.5"
                        >
                          <title>{`${pt.timeStr} — Humidity: ${pt.val}%`}</title>
                        </circle>
                      ))}

                      {/* Temperature line */}
                      {tsPlotData.tempPoints.length > 1 && (
                        <polyline
                          fill="none"
                          stroke="#f59e0b"
                          strokeWidth="2.5"
                          points={tsPlotData.tempPolyline}
                        />
                      )}
                      {tsPlotData.tempPoints.map((pt, idx) => (
                        <g key={`t-${idx}`}>
                          <circle
                            cx={pt.x}
                            cy={pt.y}
                            r="4"
                            fill="#f59e0b"
                            stroke="#ffffff"
                            strokeWidth="1.5"
                          >
                            <title>{`${pt.timeStr} — Temp: ${pt.val}°C`}</title>
                          </circle>
                          <text
                            x={pt.x}
                            y={pt.y - 8}
                            textAnchor="middle"
                            fontSize="9.5"
                            fontWeight="700"
                            fill="#b45309"
                          >
                            {pt.val}°
                          </text>
                        </g>
                      ))}

                      {/* X-axis time labels (first, middle, last) */}
                      {[0, Math.floor((thingSpeakSeries.length - 1) / 2), thingSpeakSeries.length - 1]
                        .filter((v, idx, arr) => v >= 0 && arr.indexOf(v) === idx)
                        .map((idx) => {
                          const pt = tsPlotData.tempPoints[idx];
                          if (!pt) return null;
                          return (
                            <text
                              key={`lbl-${idx}`}
                              x={pt.x}
                              y={tsHeight - 8}
                              textAnchor="middle"
                              fontSize="10"
                              fill="#475569"
                            >
                              {pt.timeStr}
                            </text>
                          );
                        })}
                    </svg>
                  )}
                </div>

                {/* Day-by-Day Stored Readings Table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b text-slate-500 font-bold">
                      <tr>
                        <th className="py-3 px-4">DATE</th>
                        <th className="py-3 px-4">TIME</th>
                        <th className="py-3 px-4">TEMPERATURE</th>
                        <th className="py-3 px-4">HUMIDITY</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredDhtLogs.length === 0 ? (
                        <tr>
                          <td colSpan="4" className="py-8 text-center text-slate-400">
                            No stored DHT22 readings found for {selectedReportDate}.
                          </td>
                        </tr>
                      ) : (
                        filteredDhtLogs.map((entry) => (
                          <tr key={entry.id} className="hover:bg-slate-50">
                            <td className="py-3 px-4 font-mono text-slate-700">{entry.date}</td>
                            <td className="py-3 px-4 font-mono text-slate-500">{entry.timeStr}</td>
                            <td className="py-3 px-4 font-mono font-bold text-amber-600">{entry.temperature}°C</td>
                            <td className="py-3 px-4 font-mono font-bold text-blue-600">{entry.humidity}%</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB: HELP */}
          {activeTab === 'help' && (
            <div className="max-w-4xl mx-auto bg-white border border-slate-200 rounded-3xl p-6 text-xs space-y-3">
              <h2 className="text-lg font-bold">ESP32 Pinout Reference</h2>
              <p><strong>IR Receiver:</strong> GPIO 15</p>
              <p><strong>Relay 1:</strong> GPIO 4 | <strong>Relay 2:</strong> GPIO 16</p>
              <p><strong>DHT22 Data:</strong> GPIO 14 (with 4.7kΩ–10kΩ pull-up resistor to 3.3V)</p>
            </div>
          )}
        </main>

        {/* STATIC BOTTOM ACTIVITY LOG BAR (MOBILE-FRIENDLY DARK THEME) */}
        {activeTab === 'dashboard' && (
          <div className="fixed bottom-0 left-0 md:left-64 right-0 z-30 bg-slate-900/95 backdrop-blur-md border-t-2 border-cyan-500 px-4 sm:px-6 py-3 shadow-[0_-6px_24px_rgba(0,0,0,0.2)] text-white">
            <div className="max-w-6xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse shrink-0 mt-1 sm:mt-0" />
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-semibold text-white leading-snug break-words">
                    {activityLogs.length > 0 ? activityLogs[0].message : 'Waiting for aircond activity...'}
                  </p>
                  {activityLogs.length > 0 && (
                    <span className="font-mono text-[10px] text-slate-400 block sm:hidden mt-0.5">
                      {activityLogs[0].timeStr}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 shrink-0">
                {activityLogs.length > 0 && (
                  <span className="font-mono text-[11px] text-slate-400 hidden sm:inline">
                    {activityLogs[0].timeStr}
                  </span>
                )}
                <button
                  onClick={() => setActiveTab('logs')}
                  className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-[11px] font-bold text-white transition"
                >
                  View All Logs
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}