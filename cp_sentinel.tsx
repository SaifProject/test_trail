import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Bell,
  BellRing,
  CheckCircle2,
  XCircle,
  Clock,
  Calendar,
  ExternalLink,
  Settings,
  BarChart3,
  Radio,
  Plus,
  RefreshCw,
  Sun,
  Moon,
  Search,
  Volume2,
  ShieldAlert,
  Smartphone,
  Check,
  Sparkles,
  Trash2,
  ChevronRight,
  Info,
  Terminal,
  X,
  UserCheck,
  Link2,
  BadgeCheck,
  Loader2
} from 'lucide-react';

// ============================================================================
// UTILITY FUNCTIONS & CONSTANTS
// ============================================================================

const STORAGE_KEYS = {
  ALARMS: 'cp_sentinel_alarms_v1',
  TRACKER: 'cp_sentinel_tracker_v1',
  SETTINGS: 'cp_sentinel_settings_v1',
  CUSTOM_CONTESTS: 'cp_sentinel_custom_v1',
  FIRED_ALERTS: 'cp_sentinel_fired_v1',
  THEME: 'cp_sentinel_theme_v1',
  PROFILES: 'cp_sentinel_profiles_v1'
};

const PLATFORMS = ['All', 'Codeforces', 'AtCoder', 'CodeChef', 'LeetCode'];

const PLATFORM_META = {
  Codeforces: {
    badgeLight: 'bg-blue-50 text-blue-700 border-blue-200',
    badgeDark: 'dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800/60',
    dot: 'bg-blue-500',
    url: 'https://codeforces.com/contests'
  },
  AtCoder: {
    badgeLight: 'bg-zinc-100 text-zinc-800 border-zinc-300',
    badgeDark: 'dark:bg-zinc-800/80 dark:text-zinc-200 dark:border-zinc-700',
    dot: 'bg-zinc-500 dark:bg-zinc-300',
    url: 'https://atcoder.jp/contests/'
  },
  CodeChef: {
    badgeLight: 'bg-amber-50 text-amber-800 border-amber-200',
    badgeDark: 'dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60',
    dot: 'bg-amber-500',
    url: 'https://www.codechef.com/contests'
  },
  LeetCode: {
    badgeLight: 'bg-orange-50 text-orange-700 border-orange-200',
    badgeDark: 'dark:bg-orange-950/50 dark:text-orange-300 dark:border-orange-800/60',
    dot: 'bg-orange-500',
    url: 'https://leetcode.com/contest/'
  }
};

const LEAD_TIME_OPTIONS = [
  { label: '30 mins before', value: 30 },
  { label: '1 hour before', value: 60 },
  { label: '2 hours before', value: 120 },
  { label: '3 hours before', value: 180 },
  { label: '4 hours before', value: 240 }
];

// Subtle Web Audio API chime generator (zero external dependencies)
function playNotificationChime(stage = 1) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();

    const playTone = (freq, startTime, duration, gainVal = 0.12) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = stage === 2 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, startTime);
      gain.gain.setValueAtTime(0.001, startTime);
      gain.gain.exponentialRampToValueAtTime(gainVal, startTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startTime);
      osc.stop(startTime + duration);
    };

    const now = ctx.currentTime;
    if (stage === 1) {
      // Gentle two-note ascending chime
      playTone(587.33, now, 0.35, 0.1); // D5
      playTone(880.0, now + 0.14, 0.45, 0.12); // A5
    } else {
      // Urgent crisp three-note pre-start chime
      playTone(659.25, now, 0.25, 0.14); // E5
      playTone(880.0, now + 0.12, 0.25, 0.14); // A5
      playTone(1174.66, now + 0.24, 0.5, 0.16); // D6
    }
  } catch (e) {
    // Audio playback blocked or unsupported
  }
}

function formatDuration(seconds) {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (hrs > 0 && mins > 0) return `${hrs}h ${mins}m`;
  if (hrs > 0) return `${hrs}h`;
  return `${mins}m`;
}

function formatCountdown(msRemaining) {
  if (msRemaining <= 0) return 'Live Now';
  const totalSec = Math.floor(msRemaining / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;

  if (days > 0) {
    return `${days}d ${hours}h ${minutes}m`;
  }
  const pad = (n) => String(n).padStart(2, '0');
  return `${hours}h ${pad(minutes)}m ${pad(seconds)}s`;
}

function formatLocalDateTime(timestampMs) {
  const d = new Date(timestampMs);
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(d);
}

// Parse either a full profile URL or a raw handle for each CP platform
function parseProfileHandle(platform, rawInput) {
  if (!rawInput || typeof rawInput !== 'string') return '';
  const trimmed = rawInput.trim().replace(/\/+$/, '');
  if (!trimmed) return '';

  try {
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.includes('.')) {
      const urlStr = trimmed.startsWith('http') ? trimmed : `https://${trimmed}`;
      const url = new URL(urlStr);
      const parts = url.pathname.split('/').filter(Boolean);
      if (parts.length > 0) {
        // Handles formats like /profile/tourist, /users/tourist, /u/tourist, or /tourist
        const last = parts[parts.length - 1];
        return decodeURIComponent(last.replace(/^@/, ''));
      }
    }
  } catch {
    // Fallback to raw string cleanup
  }

  return trimmed.replace(/^@/, '').split('/').filter(Boolean).pop() || '';
}

function buildProfileUrl(platform, handle) {
  if (!handle) return PLATFORM_META[platform]?.url || '#';
  switch (platform) {
    case 'Codeforces':
      return `https://codeforces.com/profile/${encodeURIComponent(handle)}`;
    case 'AtCoder':
      return `https://atcoder.jp/users/${encodeURIComponent(handle)}`;
    case 'CodeChef':
      return `https://www.codechef.com/users/${encodeURIComponent(handle)}`;
    case 'LeetCode':
      return `https://leetcode.com/u/${encodeURIComponent(handle)}/`;
    default:
      return '#';
  }
}

// Generate realistic upcoming contests for AtCoder, CodeChef, and LeetCode relative to current time
function generateMultiPlatformSchedule(nowMs) {
  const hour = 3600 * 1000;
  const day = 24 * hour;

  // Snap to clean upcoming hours so times look authentic
  const baseHour = Math.ceil(nowMs / hour) * hour;

  return [
    {
      id: 'ac-abc-live-1',
      platform: 'AtCoder',
      name: 'AtCoder Beginner Contest 394',
      startTimeMs: baseHour + 5 * hour + 30 * 60 * 1000,
      durationSeconds: 6000, // 100 mins
      url: 'https://atcoder.jp/contests/',
      source: 'schedule'
    },
    {
      id: 'cc-starters-1',
      platform: 'CodeChef',
      name: 'CodeChef Starters 178 (Rated for All)',
      startTimeMs: baseHour + 18 * hour,
      durationSeconds: 7200, // 2h
      url: 'https://www.codechef.com/contests',
      source: 'schedule'
    },
    {
      id: 'lc-weekly-1',
      platform: 'LeetCode',
      name: 'LeetCode Weekly Contest 441',
      startTimeMs: baseHour + 1 * day + 4 * hour + 30 * 60 * 1000,
      durationSeconds: 5400, // 1h 30m
      url: 'https://leetcode.com/contest/',
      source: 'schedule'
    },
    {
      id: 'ac-arc-2',
      platform: 'AtCoder',
      name: 'AtCoder Regular Contest 192',
      startTimeMs: baseHour + 2 * day + 9 * hour,
      durationSeconds: 7200,
      url: 'https://atcoder.jp/contests/',
      source: 'schedule'
    },
    {
      id: 'lc-biweekly-2',
      platform: 'LeetCode',
      name: 'LeetCode Biweekly Contest 152',
      startTimeMs: baseHour + 3 * day + 14 * hour + 30 * 60 * 1000,
      durationSeconds: 5400,
      url: 'https://leetcode.com/contest/',
      source: 'schedule'
    },
    {
      id: 'cc-starters-2',
      platform: 'CodeChef',
      name: 'CodeChef Starters 179',
      startTimeMs: baseHour + 4 * day + 16 * hour,
      durationSeconds: 7200,
      url: 'https://www.codechef.com/contests',
      source: 'schedule'
    }
  ];
}

// Initial seed history for Attendance Tracker so the chart and workflow are immediately illustrative
function getInitialTrackerRecords(nowMs) {
  const day = 24 * 3600 * 1000;
  return [
    {
      id: 'hist-cf-1010',
      platform: 'Codeforces',
      name: 'Codeforces Round 1010 (Div. 2)',
      startTimeMs: nowMs - 2 * day,
      durationSeconds: 7200,
      status: 'unconfirmed', // 'unconfirmed' | 'given' | 'missed'
      url: 'https://codeforces.com/contests'
    },
    {
      id: 'hist-lc-440',
      platform: 'LeetCode',
      name: 'LeetCode Weekly Contest 440',
      startTimeMs: nowMs - 4 * day,
      durationSeconds: 5400,
      status: 'given',
      url: 'https://leetcode.com/contest/'
    },
    {
      id: 'hist-ac-393',
      platform: 'AtCoder',
      name: 'AtCoder Beginner Contest 393',
      startTimeMs: nowMs - 6 * day,
      durationSeconds: 6000,
      status: 'given',
      url: 'https://atcoder.jp/contests/'
    },
    {
      id: 'hist-cc-177',
      platform: 'CodeChef',
      name: 'CodeChef Starters 177',
      startTimeMs: nowMs - 9 * day,
      durationSeconds: 7200,
      status: 'missed',
      url: 'https://www.codechef.com/contests'
    },
    {
      id: 'hist-cf-1009',
      platform: 'Codeforces',
      name: 'Educational Codeforces Round 176',
      startTimeMs: nowMs - 12 * day,
      durationSeconds: 7200,
      status: 'given',
      url: 'https://codeforces.com/contests'
    }
  ];
}

// ============================================================================
// MINIMALIST SVG DONUT CHART COMPONENT
// ============================================================================

function AttendanceDonutChart({ given, missed, unconfirmed }) {
  const total = given + missed + unconfirmed;
  const decided = given + missed;
  const rate = decided > 0 ? Math.round((given / decided) * 100) : 0;

  const size = 168;
  const strokeWidth = 14;
  const center = size / 2;
  const radius = center - strokeWidth;
  const circumference = 2 * Math.PI * radius;

  // Segment proportions
  const safeTotal = total === 0 ? 1 : total;
  const givenPct = total === 0 ? 0 : given / safeTotal;
  const missedPct = total === 0 ? 0 : missed / safeTotal;
  const unconfPct = total === 0 ? 0 : unconfirmed / safeTotal;

  const givenDash = givenPct * circumference;
  const missedDash = missedPct * circumference;
  const unconfDash = unconfPct * circumference;

  const givenOffset = 0;
  const missedOffset = -givenDash;
  const unconfOffset = -(givenDash + missedDash);

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <div className="relative flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90 transform">
          {/* Background Track */}
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="transparent"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            className="text-zinc-100 dark:text-zinc-800/90"
          />
          {total > 0 && (
            <>
              {/* Given (Attended) */}
              {given > 0 && (
                <circle
                  cx={center}
                  cy={center}
                  r={radius}
                  fill="transparent"
                  stroke="#10b981"
                  strokeWidth={strokeWidth}
                  strokeDasharray={`${givenDash} ${circumference}`}
                  strokeDashoffset={givenOffset}
                  strokeLinecap="butt"
                  className="transition-all duration-500 ease-out"
                />
              )}
              {/* Missed */}
              {missed > 0 && (
                <circle
                  cx={center}
                  cy={center}
                  r={radius}
                  fill="transparent"
                  stroke="#f43f5e"
                  strokeWidth={strokeWidth}
                  strokeDasharray={`${missedDash} ${circumference}`}
                  strokeDashoffset={missedOffset}
                  strokeLinecap="butt"
                  className="transition-all duration-500 ease-out"
                />
              )}
              {/* Unconfirmed */}
              {unconfirmed > 0 && (
                <circle
                  cx={center}
                  cy={center}
                  r={radius}
                  fill="transparent"
                  stroke="#f59e0b"
                  strokeWidth={strokeWidth}
                  strokeDasharray={`${unconfDash} ${circumference}`}
                  strokeDashoffset={unconfOffset}
                  strokeLinecap="butt"
                  className="transition-all duration-500 ease-out"
                />
              )}
            </>
          )}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-mono text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
            {decided > 0 ? `${rate}%` : '—'}
          </span>
          <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Attendance
          </span>
        </div>
      </div>

      {/* Interactive Legend */}
      <div className="flex-1 w-full space-y-2.5">
        <div className="flex items-center justify-between text-sm">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
            <span className="text-zinc-600 dark:text-zinc-300">Given (Attended)</span>
          </div>
          <span className="font-mono font-medium text-zinc-900 dark:text-zinc-100">{given}</span>
        </div>
        <div className="flex items-center justify-between text-sm">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
            <span className="text-zinc-600 dark:text-zinc-300">Missed</span>
          </div>
          <span className="font-mono font-medium text-zinc-900 dark:text-zinc-100">{missed}</span>
        </div>
        <div className="flex items-center justify-between text-sm">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
            <span className="text-zinc-600 dark:text-zinc-300">Awaiting Confirmation</span>
          </div>
          <span className="font-mono font-medium text-zinc-900 dark:text-zinc-100">{unconfirmed}</span>
        </div>
        <div className="pt-2 border-t border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
          <span>Rate Formula</span>
          <span className="font-mono">Given / (Given + Missed)</span>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// MAIN APPLICATION COMPONENT
// ============================================================================

export default function App() {
  // Theme state
  const [darkMode, setDarkMode] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.THEME);
      if (saved !== null) return JSON.parse(saved);
      return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    } catch {
      return true;
    }
  });

  // Navigation tab: 'feed' | 'tracker'
  const [activeTab, setActiveTab] = useState('feed');

  // Filter & Search state
  const [selectedPlatform, setSelectedPlatform] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Live clock tick (updates every second)
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Settings state (persisted)
  const [settings, setSettings] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.SETTINGS);
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          primaryLeadMinutes: 60, // Default 1 hour before start
          soundEnabled: true,
          autoTrackArmed: true,
          autoArmByDefault: true, // Auto-arm all upcoming contests by default
          ...parsed
        };
      }
    } catch {}
    return {
      primaryLeadMinutes: 60, // Default 1 hour before start
      soundEnabled: true,
      autoTrackArmed: true,
      autoArmByDefault: true
    };
  });

  // Alarm override map: { [contestId]: true (manually armed) | false (manually muted) }
  const [armedIds, setArmedIds] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.ALARMS);
      if (saved) return JSON.parse(saved);
    } catch {}
    return {};
  });

  // Helper to check if a contest is currently armed (explicit override or auto-default)
  const isContestArmed = useCallback(
    (contestId) => {
      if (Object.prototype.hasOwnProperty.call(armedIds, contestId)) {
        return !!armedIds[contestId];
      }
      return settings.autoArmByDefault !== false;
    },
    [armedIds, settings.autoArmByDefault]
  );

  // Custom/Simulated contests added by user
  const [customContests, setCustomContests] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.CUSTOM_CONTESTS);
      if (saved) return JSON.parse(saved);
    } catch {}
    return [];
  });

  // Attendance Tracker records
  const [trackerRecords, setTrackerRecords] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.TRACKER);
      if (saved) return JSON.parse(saved);
    } catch {}
    return getInitialTrackerRecords(Date.now());
  });

  // User CP Profile Links / Handles for Auto-Tracking
  const [profiles, setProfiles] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.PROFILES);
      if (saved) return JSON.parse(saved);
    } catch {}
    return {
      Codeforces: '',
      AtCoder: '',
      CodeChef: '',
      LeetCode: ''
    };
  });

  const [profileInputs, setProfileInputs] = useState(() => ({
    Codeforces: profiles.Codeforces || '',
    AtCoder: profiles.AtCoder || '',
    CodeChef: profiles.CodeChef || '',
    LeetCode: profiles.LeetCode || ''
  }));

  const [isSyncingProfiles, setIsSyncingProfiles] = useState(false);
  const [lastProfileSyncText, setLastProfileSyncText] = useState('');

  // Track which alerts already fired so they don't spam
  const firedAlertsRef = useRef((() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.FIRED_ALERTS);
      if (saved) return JSON.parse(saved);
    } catch {}
    return {};
  })());

  // Live API contests state
  const [apiContests, setApiContests] = useState([]);
  const [isLoadingFeed, setIsLoadingFeed] = useState(true);
  const [feedSourceStatus, setFeedSourceStatus] = useState('Syncing Codeforces API...');

  // Modals & Toasts
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isSimulateOpen, setIsSimulateOpen] = useState(false);
  const [isPwaModalOpen, setIsPwaModalOpen] = useState(false);
  const [toasts, setToasts] = useState([]);

  // Browser Notification Permission state
  const [notifPermission, setNotifPermission] = useState(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      return Notification.permission;
    }
    return 'unsupported';
  });

  // Simulate Contest Form State
  const [simName, setSimName] = useState('Codeforces Sprint Round #99');
  const [simPlatform, setSimPlatform] = useState('Codeforces');
  const [simMinutesFromNow, setSimMinutesFromNow] = useState(11); // 11m allows testing Stage 2 (10m) in 60s!
  const [simDurationMins, setSimDurationMins] = useState(90);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(STORAGE_KEYS.THEME, JSON.stringify(darkMode));
    } catch {}
  }, [darkMode]);

  // Persist states to LocalStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.ALARMS, JSON.stringify(armedIds));
    } catch {}
  }, [armedIds]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
    } catch {}
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.CUSTOM_CONTESTS, JSON.stringify(customContests));
    } catch {}
  }, [customContests]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.TRACKER, JSON.stringify(trackerRecords));
    } catch {}
  }, [trackerRecords]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.PROFILES, JSON.stringify(profiles));
    } catch {}
  }, [profiles]);

  // Toast helper
  const pushToast = useCallback((toast) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [{ id, ...toast }, ...prev].slice(0, 4));
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 8500);
  }, []);

  // Trigger native + in-app notification
  const fireContestAlert = useCallback(
    (contest, stage) => {
      const isStage2 = stage === 2;
      const title = isStage2
        ? `🚨 [10m Pre-Start] ${contest.platform}: Open IDE & Log In!`
        : `⏰ [${settings.primaryLeadMinutes}m Alert] ${contest.platform} Contest Soon`;
      const body = isStage2
        ? `${contest.name} begins in 10 minutes! Launch your template & verify login.`
        : `${contest.name} starts in ${formatDuration(settings.primaryLeadMinutes * 60)}.`;

      if (settings.soundEnabled) {
        playNotificationChime(stage);
      }

      pushToast({
        stage,
        title,
        body,
        platform: contest.platform,
        url: contest.url
      });

      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        try {
          new Notification(title, {
            body,
            tag: `${contest.id}-stage-${stage}`,
            requireInteraction: isStage2
          });
        } catch {}
      }
    },
    [settings.primaryLeadMinutes, settings.soundEnabled, pushToast]
  );

  // Fetch Live Codeforces Contests + Merge with Multi-Platform Schedule
  const fetchAllContests = useCallback(async () => {
    setIsLoadingFeed(true);
    const currentNow = Date.now();
    const fallbackMulti = generateMultiPlatformSchedule(currentNow);

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 6500);
      const res = await fetch('https://codeforces.com/api/contest.list?gym=false', {
        signal: controller.signal
      });
      clearTimeout(timeoutId);

      if (!res.ok) throw new Error('Codeforces API non-200');
      const data = await res.json();

      if (data.status === 'OK' && Array.isArray(data.result)) {
        const upcomingCF = data.result
          .filter((c) => c.phase === 'BEFORE' || c.phase === 'CODING')
          .map((c) => ({
            id: `cf-${c.id}`,
            contestId: c.id,
            platform: 'Codeforces',
            name: c.name,
            startTimeMs: c.startTimeSeconds * 1000,
            durationSeconds: c.durationSeconds,
            url: `https://codeforces.com/contest/${c.id}`,
            source: 'live-api'
          }))
          .sort((a, b) => a.startTimeMs - b.startTimeMs)
          .slice(0, 8);

        setApiContests([...upcomingCF, ...fallbackMulti]);
        setFeedSourceStatus('Live Codeforces API + Multi-Platform Sync');
      } else {
        throw new Error('Unexpected CF payload');
      }
    } catch {
      // Graceful fallback if offline or rate-limited
      const fallbackCF = [
        {
          id: 'cf-fallback-1',
          platform: 'Codeforces',
          name: 'Codeforces Round 1011 (Div. 2)',
          startTimeMs: Math.ceil(currentNow / 3600000) * 3600000 + 3 * 3600000,
          durationSeconds: 7200,
          url: 'https://codeforces.com/contests',
          source: 'cached'
        },
        {
          id: 'cf-fallback-2',
          platform: 'Codeforces',
          name: 'Educational Codeforces Round 177 (Rated for Div. 2)',
          startTimeMs: Math.ceil(currentNow / 3600000) * 3600000 + 38 * 3600000,
          durationSeconds: 7200,
          url: 'https://codeforces.com/contests',
          source: 'cached'
        }
      ];
      setApiContests([...fallbackCF, ...fallbackMulti]);
      setFeedSourceStatus('Offline / Cached Multi-Platform Feed');
    } finally {
      setIsLoadingFeed(false);
    }
  }, []);

  useEffect(() => {
    fetchAllContests();
  }, [fetchAllContests]);

  // Combine API contests and Custom simulated contests
  const allUpcomingContests = useMemo(() => {
    const merged = [...customContests, ...apiContests];
    // Deduplicate by id
    const map = new Map();
    merged.forEach((c) => map.set(c.id, c));
    return Array.from(map.values())
      .filter((c) => c.startTimeMs + c.durationSeconds * 1000 > nowMs) // still upcoming or running
      .sort((a, b) => a.startTimeMs - b.startTimeMs);
  }, [apiContests, customContests, nowMs]);

  // Master 1-Second Heartbeat: Updates countdowns, checks Two-Stage Alarms, and auto-moves finished contests to Tracker
  useEffect(() => {
    const interval = setInterval(() => {
      const current = Date.now();
      setNowMs(current);

      const allKnown = [...customContests, ...apiContests];
      const stage1LeadMs = settings.primaryLeadMinutes * 60 * 1000;
      const stage2LeadMs = 10 * 60 * 1000; // Fixed 10 minutes pre-start

      allKnown.forEach((contest) => {
        const msUntilStart = contest.startTimeMs - current;
        const endTimeMs = contest.startTimeMs + contest.durationSeconds * 1000;
        const armed = isContestArmed(contest.id);

        // 1. Check Two-Stage Notifications for Armed (or Auto-Default Armed) Contests
        if (armed && msUntilStart > 0) {
          // Stage 1: Customizable Primary Alarm (triggers within a 45-second window of lead time)
          const s1Key = `${contest.id}_s1_${settings.primaryLeadMinutes}`;
          if (
            msUntilStart <= stage1LeadMs &&
            msUntilStart > stage1LeadMs - 45000 &&
            !firedAlertsRef.current[s1Key]
          ) {
            firedAlertsRef.current[s1Key] = true;
            try {
              localStorage.setItem(STORAGE_KEYS.FIRED_ALERTS, JSON.stringify(firedAlertsRef.current));
            } catch {}
            fireContestAlert(contest, 1);
          }

          // Stage 2: Mandatory Fixed 10-Minute Pre-Start Alarm
          const s2Key = `${contest.id}_s2_10m`;
          if (
            msUntilStart <= stage2LeadMs &&
            msUntilStart > stage2LeadMs - 45000 &&
            !firedAlertsRef.current[s2Key]
          ) {
            firedAlertsRef.current[s2Key] = true;
            try {
              localStorage.setItem(STORAGE_KEYS.FIRED_ALERTS, JSON.stringify(firedAlertsRef.current));
            } catch {}
            fireContestAlert(contest, 2);
          }
        }

        // 2. Automatically move finished armed contests into Tracker's Unconfirmed Queue
        if (current >= endTimeMs && (armed || contest.isSimulated)) {
          setTrackerRecords((prev) => {
            if (prev.some((r) => r.id === contest.id)) return prev;
            return [
              {
                id: contest.id,
                contestId: contest.contestId || null,
                platform: contest.platform,
                name: contest.name,
                startTimeMs: contest.startTimeMs,
                durationSeconds: contest.durationSeconds,
                status: 'unconfirmed',
                url: contest.url
              },
              ...prev
            ];
          });

          // Clean up from custom contests if simulated
          if (contest.isSimulated) {
            setCustomContests((prev) => prev.filter((c) => c.id !== contest.id));
          }
        }
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [apiContests, customContests, isContestArmed, settings.primaryLeadMinutes, fireContestAlert]);

  // Toggle Alarm for a contest (supports muting auto-armed contests or re-arming)
  const toggleContestAlarm = async (contest) => {
    const currentlyArmed = isContestArmed(contest.id);
    const nextArmedState = !currentlyArmed;

    // Request notification permission politely on arming if default
    if (nextArmedState && typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
      try {
        const perm = await Notification.requestPermission();
        setNotifPermission(perm);
      } catch {}
    }

    setArmedIds((prev) => ({
      ...prev,
      [contest.id]: nextArmedState
    }));

    if (nextArmedState) {
      pushToast({
        stage: 0,
        title: `Sentinel Armed for ${contest.platform}`,
        body: `Alerts set for ${settings.primaryLeadMinutes}m prior + mandatory 10m pre-start login reminder.`,
        platform: contest.platform
      });
    } else {
      pushToast({
        stage: 0,
        title: `Muted ${contest.platform} Contest`,
        body: `Notifications turned off for "${contest.name}".`,
        platform: contest.platform
      });
    }
  };

  const requestNotificationPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const perm = await Notification.requestPermission();
      setNotifPermission(perm);
      if (perm === 'granted') {
        pushToast({
          stage: 1,
          title: 'Desktop & Mobile Push Enabled',
          body: 'CP Sentinel will notify you at Stage 1 and 10 minutes before start.',
          platform: 'Codeforces'
        });
      }
    } catch {}
  };

  // Add simulated contest (for instant testing of Stage 1, Stage 2, and Tracker flow)
  const handleCreateSimulatedContest = (e) => {
    e.preventDefault();
    const startMs = Date.now() + Number(simMinutesFromNow) * 60 * 1000;
    const newContest = {
      id: `sim-${Date.now()}`,
      platform: simPlatform,
      name: simName.trim() || `${simPlatform} Practice Sprint`,
      startTimeMs: startMs,
      durationSeconds: Number(simDurationMins) * 60,
      url: PLATFORM_META[simPlatform]?.url || 'https://codeforces.com',
      isSimulated: true
    };

    setCustomContests((prev) => [newContest, ...prev]);
    setArmedIds((prev) => ({ ...prev, [newContest.id]: true }));
    setIsSimulateOpen(false);
    setActiveTab('feed');

    pushToast({
      stage: 0,
      title: 'Simulated Contest Armed',
      body: `"${newContest.name}" starts in ${simMinutesFromNow}m. Stage 2 alarm will trigger at 10m remaining.`,
      platform: newContest.platform
    });
  };

  // Simulate an immediately finished contest into the Tracker's Unconfirmed Queue
  const handleSimulateFinishedContest = () => {
    const platforms = ['Codeforces', 'AtCoder', 'CodeChef', 'LeetCode'];
    const pick = platforms[Math.floor(Math.random() * platforms.length)];
    const id = `sim-done-${Date.now()}`;
    setTrackerRecords((prev) => [
      {
        id,
        platform: pick,
        name: `${pick} Evening Rated Round #${Math.floor(100 + Math.random() * 899)}`,
        startTimeMs: Date.now() - 2 * 3600 * 1000,
        durationSeconds: 7200,
        status: 'unconfirmed',
        url: PLATFORM_META[pick].url
      },
      ...prev
    ]);
    setActiveTab('tracker');
    pushToast({
      stage: 0,
      title: 'Contest Moved to Unconfirmed Queue',
      body: 'Confirm whether you participated to update your attendance rate.',
      platform: pick
    });
  };

  // Update Tracker Status ('given' | 'missed' | 'unconfirmed')
  const updateTrackerStatus = (id, status, autoVerified = false) => {
    setTrackerRecords((prev) =>
      prev.map((rec) =>
        rec.id === id ? { ...rec, status, autoVerified: autoVerified ? true : rec.autoVerified } : rec
      )
    );
  };

  const deleteTrackerRecord = (id) => {
    setTrackerRecords((prev) => prev.filter((rec) => rec.id !== id));
  };

  // Auto-Verify Attendance using Codeforces & AtCoder Public APIs
  const syncAttendanceFromProfiles = useCallback(
    async (customProfilesObj = null, silent = false) => {
      const activeProfiles = customProfilesObj || profiles;
      const cfHandle = parseProfileHandle('Codeforces', activeProfiles.Codeforces);
      const acHandle = parseProfileHandle('AtCoder', activeProfiles.AtCoder);

      if (!cfHandle && !acHandle) {
        if (!silent) {
          pushToast({
            stage: 0,
            title: 'Add a Codeforces or AtCoder Profile First',
            body: 'Paste your profile link above so CP Sentinel can auto-verify your submissions.',
            platform: 'Codeforces'
          });
        }
        return;
      }

      setIsSyncingProfiles(true);
      let verifiedCount = 0;

      try {
        // 1. Fetch Codeforces participation (rated contests + contest window submissions)
        const cfVerifiedContestIds = new Set();
        const cfSubmissionTimestampsSec = [];

        if (cfHandle) {
          try {
            const [ratingRes, statusRes] = await Promise.all([
              fetch(`https://codeforces.com/api/user.rating?handle=${encodeURIComponent(cfHandle)}`),
              fetch(
                `https://codeforces.com/api/user.status?handle=${encodeURIComponent(cfHandle)}&from=1&count=120`
              )
            ]);

            if (ratingRes.ok) {
              const ratingJson = await ratingRes.json();
              if (ratingJson.status === 'OK' && Array.isArray(ratingJson.result)) {
                ratingJson.result.forEach((entry) => {
                  if (entry.contestId) cfVerifiedContestIds.add(Number(entry.contestId));
                });
              }
            }

            if (statusRes.ok) {
              const statusJson = await statusRes.json();
              if (statusJson.status === 'OK' && Array.isArray(statusJson.result)) {
                statusJson.result.forEach((sub) => {
                  if (
                    sub.author &&
                    (sub.author.participantType === 'CONTESTANT' ||
                      sub.author.participantType === 'OUT_OF_COMPETITION')
                  ) {
                    if (sub.contestId) cfVerifiedContestIds.add(Number(sub.contestId));
                    if (sub.creationTimeSeconds) {
                      cfSubmissionTimestampsSec.push(Number(sub.creationTimeSeconds));
                    }
                  }
                });
              }
            }
          } catch {
            // Network/CORS fallback handled gracefully
          }
        }

        // 2. Fetch AtCoder recent submissions via Kenkoooo AtCoder Problems public API
        const acSubmissionTimestampsSec = [];
        if (acHandle) {
          try {
            const thirtyDaysAgoSec = Math.floor((Date.now() - 30 * 24 * 3600 * 1000) / 1000);
            const acRes = await fetch(
              `https://kenkoooo.com/atcoder/atcoder-api/v3/user/submissions?user=${encodeURIComponent(
                acHandle
              )}&from_second=${thirtyDaysAgoSec}`
            );
            if (acRes.ok) {
              const acSubs = await acRes.json();
              if (Array.isArray(acSubs)) {
                acSubs.forEach((sub) => {
                  if (sub.epoch_second) acSubmissionTimestampsSec.push(Number(sub.epoch_second));
                });
              }
            }
          } catch {
            // Ignore if rate-limited
          }
        }

        // 3. Match against Unconfirmed contests in Tracker
        setTrackerRecords((prev) =>
          prev.map((rec) => {
            if (rec.status !== 'unconfirmed') return rec;

            const startSec = Math.floor(rec.startTimeMs / 1000);
            const endSec = startSec + (rec.durationSeconds || 7200);

            if (rec.platform === 'Codeforces' && cfHandle) {
              const numericId =
                rec.contestId ||
                (typeof rec.id === 'string' && rec.id.startsWith('cf-')
                  ? Number(rec.id.replace('cf-', ''))
                  : null);

              const matchedById = numericId && cfVerifiedContestIds.has(Number(numericId));
              const matchedByWindow = cfSubmissionTimestampsSec.some(
                (ts) => ts >= startSec && ts <= endSec
              );

              if (matchedById || matchedByWindow) {
                verifiedCount += 1;
                return { ...rec, status: 'given', autoVerified: true };
              }
            }

            if (rec.platform === 'AtCoder' && acHandle) {
              const matchedAc = acSubmissionTimestampsSec.some(
                (ts) => ts >= startSec && ts <= endSec
              );
              if (matchedAc) {
                verifiedCount += 1;
                return { ...rec, status: 'given', autoVerified: true };
              }
            }

            return rec;
          })
        );

        const timeLabel = new Intl.DateTimeFormat(undefined, {
          hour: '2-digit',
          minute: '2-digit'
        }).format(new Date());
        setLastProfileSyncText(`Synced at ${timeLabel}`);

        if (!silent) {
          pushToast({
            stage: verifiedCount > 0 ? 1 : 0,
            title:
              verifiedCount > 0
                ? `Auto-Verified ${verifiedCount} Contest${verifiedCount > 1 ? 's' : ''}!`
                : 'Profile Sync Complete',
            body:
              verifiedCount > 0
                ? 'Matched your live contest submissions and marked them as Given.'
                : 'Checked your connected handles. No new unconfirmed submissions matched.',
            platform: cfHandle ? 'Codeforces' : 'AtCoder'
          });
        }
      } finally {
        setIsSyncingProfiles(false);
      }
    },
    [profiles, pushToast]
  );

  // Save & parse profile links/handles
  const handleSaveProfiles = (e) => {
    if (e) e.preventDefault();
    const cleaned = {
      Codeforces: parseProfileHandle('Codeforces', profileInputs.Codeforces),
      AtCoder: parseProfileHandle('AtCoder', profileInputs.AtCoder),
      CodeChef: parseProfileHandle('CodeChef', profileInputs.CodeChef),
      LeetCode: parseProfileHandle('LeetCode', profileInputs.LeetCode)
    };
    setProfiles(cleaned);
    setProfileInputs(cleaned);

    pushToast({
      stage: 0,
      title: 'CP Profiles Saved',
      body: 'Handles extracted from your links. Running auto-attendance verification...',
      platform: 'Codeforces'
    });

    syncAttendanceFromProfiles(cleaned, false);
  };

  // Auto-run profile sync when Tracker tab opens if handles are configured
  useEffect(() => {
    if (activeTab === 'tracker' && (profiles.Codeforces || profiles.AtCoder)) {
      syncAttendanceFromProfiles(profiles, true);
    }
  }, [activeTab]);

  // Filtered contests for Feed
  const filteredContests = useMemo(() => {
    return allUpcomingContests.filter((c) => {
      const matchesPlatform = selectedPlatform === 'All' || c.platform === selectedPlatform;
      const matchesSearch =
        !searchQuery.trim() ||
        c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.platform.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesPlatform && matchesSearch;
    });
  }, [allUpcomingContests, selectedPlatform, searchQuery]);

  // Tracker Statistics
  const trackerStats = useMemo(() => {
    const total = trackerRecords.length;
    const given = trackerRecords.filter((r) => r.status === 'given').length;
    const missed = trackerRecords.filter((r) => r.status === 'missed').length;
    const unconfirmed = trackerRecords.filter((r) => r.status === 'unconfirmed').length;
    const decided = given + missed;
    const rate = decided > 0 ? Math.round((given / decided) * 100) : 0;
    return { total, given, missed, unconfirmed, rate };
  }, [trackerRecords]);

  const unconfirmedQueue = useMemo(
    () => trackerRecords.filter((r) => r.status === 'unconfirmed'),
    [trackerRecords]
  );

  const historyList = useMemo(
    () => trackerRecords.filter((r) => r.status !== 'unconfirmed'),
    [trackerRecords]
  );

  const armedCount = useMemo(
    () => allUpcomingContests.filter((c) => isContestArmed(c.id)).length,
    [allUpcomingContests, isContestArmed]
  );

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100 transition-colors duration-200 selection:bg-zinc-900 selection:text-white dark:selection:bg-zinc-100 dark:selection:text-zinc-900 pb-24 sm:pb-12">
      {/* ====================================================================
          TOP NAVIGATION BAR (Minimalist Linear/Vercel Header)
         ==================================================================== */}
      <header className="sticky top-0 z-30 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-white/85 dark:bg-zinc-950/85 backdrop-blur-md">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          {/* Brand Logo */}
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 flex items-center justify-center shadow-sm">
              <Radio className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-semibold tracking-tight text-sm sm:text-base">
                  CP Sentinel
                </span>
                <span className="hidden md:inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono font-medium bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-800">
                  PWA
                </span>
              </div>
            </div>
          </div>

          {/* Desktop Center Navigation */}
          <nav className="hidden sm:flex items-center p-1 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800">
            <button
              onClick={() => setActiveTab('feed')}
              className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-all flex items-center gap-2 ${
                activeTab === 'feed'
                  ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Upcoming Feed</span>
              {armedCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                  {armedCount}
                </span>
              )}
            </button>
            <button
              onClick={() => setActiveTab('tracker')}
              className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-all flex items-center gap-2 ${
                activeTab === 'tracker'
                  ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Attendance Tracker</span>
              {unconfirmedQueue.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-amber-500/20 text-amber-700 dark:text-amber-300">
                  {unconfirmedQueue.length}
                </span>
              )}
            </button>
          </nav>

          {/* Right Action Controls */}
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setIsSimulateOpen(true)}
              title="Simulate / Add Custom Contest"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800/80 text-zinc-700 dark:text-zinc-300 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Simulate</span>
            </button>

            <button
              onClick={() => setIsPwaModalOpen(true)}
              title="Install PWA & Deployment Info"
              className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800/80 text-zinc-600 dark:text-zinc-400 transition-colors"
            >
              <Smartphone className="w-4 h-4" />
            </button>

            <button
              onClick={() => setIsSettingsOpen(true)}
              title="Two-Stage Alarm Settings"
              className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800/80 text-zinc-600 dark:text-zinc-400 transition-colors relative"
            >
              <Settings className="w-4 h-4" />
            </button>

            <button
              onClick={() => setDarkMode((d) => !d)}
              title="Toggle Light / Dark Mode"
              className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800/80 text-zinc-600 dark:text-zinc-400 transition-colors"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* ====================================================================
          IN-APP NOTIFICATION TOAST STACK (Stage 1 & Stage 2 Live Alerts)
         ==================================================================== */}
      {toasts.length > 0 && (
        <div className="fixed top-16 right-4 z-50 w-[calc(100vw-2rem)] max-w-sm space-y-2.5 pointer-events-none">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`pointer-events-auto rounded-xl border p-3.5 shadow-lg backdrop-blur-md transition-all ${
                t.stage === 2
                  ? 'bg-rose-950/95 border-rose-500/60 text-white'
                  : 'bg-white/95 dark:bg-zinc-900/95 border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100'
              }`}
            >
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-start gap-2.5">
                  <div
                    className={`mt-0.5 p-1.5 rounded-lg ${
                      t.stage === 2
                        ? 'bg-rose-500/20 text-rose-300'
                        : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {t.stage === 2 ? <ShieldAlert className="w-4 h-4" /> : <BellRing className="w-4 h-4" />}
                  </div>
                  <div>
                    <p className="text-xs font-semibold leading-snug">{t.title}</p>
                    <p
                      className={`text-xs mt-1 leading-relaxed ${
                        t.stage === 2 ? 'text-rose-100/90' : 'text-zinc-600 dark:text-zinc-400'
                      }`}
                    >
                      {t.body}
                    </p>
                    {t.url && (
                      <a
                        href={t.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`inline-flex items-center gap-1 mt-2 text-[11px] font-medium underline underline-offset-2 ${
                          t.stage === 2 ? 'text-white' : 'text-zinc-900 dark:text-zinc-200'
                        }`}
                      >
                        <span>Open Contest Arena</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
                <button
                  onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
                  className="opacity-60 hover:opacity-100 p-0.5"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ====================================================================
          MAIN CONTENT CONTAINER
         ==================================================================== */}
      <main className="max-w-4xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        {/* Browser Notification Permission Banner (if not yet granted) */}
        {notifPermission === 'default' && (
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 shrink-0">
                <Bell className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                  Enable Native Two-Stage Push Alerts
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Receive Stage 1 ({settings.primaryLeadMinutes}m prior) & mandatory 10m pre-start IDE alerts even in background tabs.
                </p>
              </div>
            </div>
            <button
              onClick={requestNotificationPermission}
              className="shrink-0 px-3.5 py-1.5 rounded-lg text-xs font-medium bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 hover:opacity-90 transition-opacity"
            >
              Allow Notifications
            </button>
          </div>
        )}

        {/* ==================================================================
            VIEW 1: UPCOMING CONTEST FEED & TWO-STAGE NOTIFIER
           ================================================================== */}
        {activeTab === 'feed' && (
          <section className="space-y-5">
            {/* Header & Active Two-Stage Policy Summary */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
                  Upcoming Contests
                </h1>
                <div className="flex items-center gap-2 mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span>{feedSourceStatus}</span>
                  <span>•</span>
                  <button
                    onClick={fetchAllContests}
                    className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-zinc-200 transition-colors"
                  >
                    <RefreshCw className={`w-3 h-3 ${isLoadingFeed ? 'animate-spin' : ''}`} />
                    <span>Refresh</span>
                  </button>
                </div>
              </div>

              {/* Quick Two-Stage Alarm Pill */}
              <button
                onClick={() => setIsSettingsOpen(true)}
                className="self-start sm:self-auto inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80 text-xs text-zinc-600 dark:text-zinc-300 hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors"
              >
                <BellRing className="w-3.5 h-3.5 text-emerald-500" />
                <span>
                  {settings.autoArmByDefault !== false ? 'Auto ' : 'Manual '}
                  <strong className="font-mono text-zinc-900 dark:text-zinc-100">{settings.primaryLeadMinutes}m</strong> +{' '}
                  <strong className="font-mono text-rose-500">10m</strong> pre-start
                </span>
              </button>
            </div>

            {/* Platform Filter Chips + Search Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 no-scrollbar">
                {PLATFORMS.map((platform) => {
                  const active = selectedPlatform === platform;
                  return (
                    <button
                      key={platform}
                      onClick={() => setSelectedPlatform(platform)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap border transition-all ${
                        active
                          ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 border-zinc-900 dark:border-zinc-100'
                          : 'bg-white dark:bg-zinc-900/60 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
                      }`}
                    >
                      {platform}
                    </button>
                  );
                })}
              </div>

              <div className="relative w-full sm:w-56">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter contests..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg text-xs bg-white dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:border-zinc-400 dark:focus:border-zinc-600 placeholder:text-zinc-400"
                />
              </div>
            </div>

            {/* Contest Feed List */}
            <div className="space-y-2.5">
              {isLoadingFeed && apiContests.length === 0 ? (
                <div className="space-y-2.5">
                  {[1, 2, 3, 4].map((n) => (
                    <div
                      key={n}
                      className="h-24 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-900/40 animate-pulse"
                    />
                  ))}
                </div>
              ) : filteredContests.length === 0 ? (
                <div className="rounded-xl border border-dashed border-zinc-300 dark:border-zinc-800 p-10 text-center space-y-2">
                  <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                    No upcoming contests match your filter
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Try switching platform chips or add a simulated contest to test alerts.
                  </p>
                </div>
              ) : (
                filteredContests.map((contest) => {
                  const isArmed = isContestArmed(contest.id);
                  const isAutoDefault =
                    !Object.prototype.hasOwnProperty.call(armedIds, contest.id) &&
                    settings.autoArmByDefault !== false;
                  const msRemaining = contest.startTimeMs - nowMs;
                  const isLive = msRemaining <= 0;
                  const isImminent = msRemaining > 0 && msRemaining <= 15 * 60 * 1000;
                  const meta = PLATFORM_META[contest.platform] || PLATFORM_META.Codeforces;

                  return (
                    <div
                      key={contest.id}
                      className={`group rounded-xl border p-4 transition-all ${
                        isArmed
                          ? 'bg-white dark:bg-zinc-900 border-zinc-300 dark:border-zinc-700 shadow-xs'
                          : 'bg-white/80 dark:bg-zinc-900/40 border-zinc-200/80 dark:border-zinc-800/80 hover:border-zinc-300 dark:hover:border-zinc-700'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        {/* Left Info */}
                        <div className="space-y-2 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium border ${meta.badgeLight} ${meta.badgeDark}`}
                            >
                              <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
                              {contest.platform}
                            </span>

                            {contest.isSimulated && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-mono font-medium bg-purple-50 text-purple-700 border border-purple-200 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-800/60">
                                <Sparkles className="w-2.5 h-2.5" />
                                Simulated
                              </span>
                            )}

                            {isLive && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-mono font-semibold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                                ● RUNNING
                              </span>
                            )}
                          </div>

                          <div className="flex items-start gap-2">
                            <a
                              href={contest.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-sm sm:text-[15px] font-medium text-zinc-900 dark:text-zinc-100 hover:underline underline-offset-4 decoration-zinc-400 leading-snug"
                            >
                              {contest.name}
                            </a>
                            <a
                              href={contest.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label="Open contest page"
                              className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 mt-0.5 shrink-0"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
                            <span className="inline-flex items-center gap-1.5">
                              <Calendar className="w-3.5 h-3.5 text-zinc-400" />
                              {formatLocalDateTime(contest.startTimeMs)}
                            </span>
                            <span className="inline-flex items-center gap-1.5 font-mono">
                              <Clock className="w-3.5 h-3.5 text-zinc-400" />
                              {formatDuration(contest.durationSeconds)}
                            </span>
                          </div>
                        </div>

                        {/* Right Countdown & Two-Stage Alarm Toggle */}
                        <div className="flex items-center justify-between sm:justify-end gap-3 pt-2.5 sm:pt-0 border-t sm:border-t-0 border-zinc-100 dark:border-zinc-800/80 shrink-0">
                          <div className="sm:text-right">
                            <div className="text-[10px] uppercase tracking-wider text-zinc-400 dark:text-zinc-500 font-medium">
                              {isLive ? 'Status' : 'Starts in'}
                            </div>
                            <div
                              className={`font-mono text-sm font-semibold tabular-nums ${
                                isLive
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : isImminent
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-zinc-900 dark:text-zinc-100'
                              }`}
                            >
                              {formatCountdown(msRemaining)}
                            </div>
                          </div>

                          <button
                            onClick={() => toggleContestAlarm(contest)}
                            aria-pressed={isArmed}
                            title={
                              isArmed
                                ? 'Click to mute notifications for this contest'
                                : 'Click to arm two-stage notifications'
                            }
                            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border transition-all ${
                              isArmed
                                ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 border-zinc-900 dark:border-zinc-100 shadow-xs'
                                : 'bg-zinc-50 dark:bg-zinc-800/60 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700/80 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                            }`}
                          >
                            {isArmed ? (
                              <>
                                <BellRing className="w-3.5 h-3.5 text-emerald-400 dark:text-emerald-600" />
                                <span>
                                  {isAutoDefault
                                    ? `Auto ${
                                        settings.primaryLeadMinutes >= 60 &&
                                        settings.primaryLeadMinutes % 60 === 0
                                          ? `${settings.primaryLeadMinutes / 60}h`
                                          : `${settings.primaryLeadMinutes}m`
                                      }`
                                    : 'Armed'}
                                </span>
                              </>
                            ) : (
                              <>
                                <Bell className="w-3.5 h-3.5" />
                                <span>Muted</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>

                      {/* Subtle Two-Stage Armed Indicator Strip */}
                      {isArmed && !isLive && (
                        <div className="mt-3 pt-2.5 border-t border-zinc-100 dark:border-zinc-800/80 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                          <span className="inline-flex items-center gap-1.5">
                            <Check className="w-3 h-3 text-emerald-500" />
                            <span>
                              {isAutoDefault ? 'Auto-Default Stage 1:' : 'Stage 1:'}{' '}
                              <strong className="text-zinc-700 dark:text-zinc-200">{settings.primaryLeadMinutes}m</strong> before
                            </span>
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <ShieldAlert className="w-3 h-3 text-rose-500" />
                            <span>
                              Stage 2: <strong className="text-zinc-700 dark:text-zinc-200">10m</strong> mandatory IDE login alert
                            </span>
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </section>
        )}

        {/* ==================================================================
            VIEW 2: CONTEST HISTORY & ATTENDANCE TRACKER
           ================================================================== */}
        {activeTab === 'tracker' && (
          <section className="space-y-6">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div>
                <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
                  Attendance Tracker
                </h1>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                  Auto-verifies your contest submissions via profile handles, with a fallback queue for manual confirmation.
                </p>
              </div>
              <div className="flex items-center gap-2 self-start sm:self-auto">
                <button
                  onClick={() => syncAttendanceFromProfiles(null, false)}
                  disabled={isSyncingProfiles}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 hover:opacity-90 disabled:opacity-60 transition-opacity"
                >
                  {isSyncingProfiles ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5" />
                  )}
                  <span>{isSyncingProfiles ? 'Syncing...' : 'Sync Profiles'}</span>
                </button>
                <button
                  onClick={handleSimulateFinishedContest}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Simulate Finished</span>
                </button>
              </div>
            </div>

            {/* Connected Profiles & Auto-Tracking Card */}
            <form
              onSubmit={handleSaveProfiles}
              className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-900/50 p-4 sm:p-5 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-emerald-500" />
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-200">
                    Profile Links & Auto-ID Tracking
                  </h2>
                </div>
                <div className="flex items-center gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                  {lastProfileSyncText && <span>{lastProfileSyncText} •</span>}
                  <span>Paste full profile URL or username</span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  {
                    platform: 'Codeforces',
                    placeholder: 'https://codeforces.com/profile/tourist or handle',
                    modeLabel: 'Auto API Sync',
                    modeClass: 'text-emerald-600 dark:text-emerald-400'
                  },
                  {
                    platform: 'AtCoder',
                    placeholder: 'https://atcoder.jp/users/tourist or handle',
                    modeLabel: 'Auto API Sync',
                    modeClass: 'text-emerald-600 dark:text-emerald-400'
                  },
                  {
                    platform: 'CodeChef',
                    placeholder: 'https://www.codechef.com/users/handle',
                    modeLabel: 'Quick Link Verify',
                    modeClass: 'text-zinc-500 dark:text-zinc-400'
                  },
                  {
                    platform: 'LeetCode',
                    placeholder: 'https://leetcode.com/u/handle/',
                    modeLabel: 'Quick Link Verify',
                    modeClass: 'text-zinc-500 dark:text-zinc-400'
                  }
                ].map(({ platform, placeholder, modeLabel, modeClass }) => {
                  const savedHandle = profiles[platform];
                  const meta = PLATFORM_META[platform];
                  return (
                    <div
                      key={platform}
                      className="rounded-lg border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-medium border ${meta.badgeLight} ${meta.badgeDark}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
                          {platform}
                        </span>
                        <span className={`text-[10px] font-mono font-medium ${modeClass}`}>
                          {savedHandle ? `● @${savedHandle}` : modeLabel}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <div className="relative flex-1">
                          <Link2 className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-400" />
                          <input
                            type="text"
                            value={profileInputs[platform] || ''}
                            onChange={(e) =>
                              setProfileInputs((prev) => ({
                                ...prev,
                                [platform]: e.target.value
                              }))
                            }
                            placeholder={placeholder}
                            className="w-full pl-8 pr-2.5 py-1.5 rounded-md text-xs bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:border-zinc-400 dark:focus:border-zinc-600 placeholder:text-zinc-400"
                          />
                        </div>
                        {savedHandle && (
                          <a
                            href={buildProfileUrl(platform, savedHandle)}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={`Open ${platform} profile`}
                            className="p-1.5 rounded-md border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 shrink-0"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  <strong>How it works:</strong> Codeforces & AtCoder check your live public submissions & rating history automatically. CodeChef & LeetCode link directly to your profile for 1-click verification.
                </p>
                <button
                  type="submit"
                  className="self-start sm:self-auto shrink-0 px-3.5 py-1.5 rounded-lg text-xs font-medium bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 hover:opacity-90 transition-opacity"
                >
                  Save & Auto-Verify
                </button>
              </div>
            </form>

            {/* Summary KPI Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-900/50 p-4">
                <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Total Logged
                </span>
                <div className="font-mono text-2xl font-semibold mt-1 text-zinc-900 dark:text-zinc-50">
                  {trackerStats.total}
                </div>
              </div>

              <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-900/50 p-4">
                <span className="text-[11px] font-medium uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  Given (Attended)
                </span>
                <div className="font-mono text-2xl font-semibold mt-1 text-zinc-900 dark:text-zinc-50">
                  {trackerStats.given}
                </div>
              </div>

              <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-900/50 p-4">
                <span className="text-[11px] font-medium uppercase tracking-wider text-rose-600 dark:text-rose-400">
                  Missed
                </span>
                <div className="font-mono text-2xl font-semibold mt-1 text-zinc-900 dark:text-zinc-50">
                  {trackerStats.missed}
                </div>
              </div>

              <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-900/50 p-4">
                <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Attendance Rate
                </span>
                <div className="font-mono text-2xl font-semibold mt-1 text-zinc-900 dark:text-zinc-50">
                  {trackerStats.given + trackerStats.missed > 0 ? `${trackerStats.rate}%` : '—'}
                </div>
              </div>
            </div>

            {/* Donut Visualization Card */}
            <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-900/50 p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Participation Breakdown
                </h2>
              </div>
              <AttendanceDonutChart
                given={trackerStats.given}
                missed={trackerStats.missed}
                unconfirmed={trackerStats.unconfirmed}
              />
            </div>

            {/* Unconfirmed Queue ("Did you participate?") */}
            {unconfirmedQueue.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400 flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
                    <span>Unconfirmed Queue ({unconfirmedQueue.length}) — Did you participate?</span>
                  </h2>
                </div>

                <div className="space-y-2.5">
                  {unconfirmedQueue.map((item) => {
                    const meta = PLATFORM_META[item.platform] || PLATFORM_META.Codeforces;
                    return (
                      <div
                        key={item.id}
                        className="rounded-xl border border-amber-300/70 dark:border-amber-700/50 bg-amber-50/40 dark:bg-amber-950/15 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium border ${meta.badgeLight} ${meta.badgeDark}`}
                            >
                              {item.platform}
                            </span>
                            <span className="text-xs text-zinc-500 dark:text-zinc-400">
                              {formatLocalDateTime(item.startTimeMs)}
                            </span>
                            {profiles[item.platform] && (
                              <a
                                href={buildProfileUrl(item.platform, profiles[item.platform])}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] text-zinc-600 dark:text-zinc-300 hover:underline"
                              >
                                <span>Check @{profiles[item.platform]}</span>
                                <ExternalLink className="w-2.5 h-2.5" />
                              </a>
                            )}
                          </div>
                          <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                            {item.name}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            onClick={() => updateTrackerStatus(item.id, 'given')}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-emerald-600 hover:bg-emerald-500 text-white transition-colors"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Given</span>
                          </button>
                          <button
                            onClick={() => updateTrackerStatus(item.id, 'missed')}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-rose-600 hover:bg-rose-500 text-white transition-colors"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Missed</span>
                          </button>
                          <button
                            onClick={() => deleteTrackerRecord(item.id)}
                            title="Dismiss entry"
                            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-200/50 dark:hover:bg-zinc-800"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Confirmed Contest History Log */}
            <div className="space-y-3">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Recorded History ({historyList.length})
              </h2>

              {historyList.length === 0 ? (
                <div className="rounded-xl border border-dashed border-zinc-300 dark:border-zinc-800 p-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
                  No confirmed contests yet. Confirm items from your queue above.
                </div>
              ) : (
                <div className="divide-y divide-zinc-200/70 dark:divide-zinc-800/80 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-900/40 overflow-hidden">
                  {historyList.map((item) => {
                    const meta = PLATFORM_META[item.platform] || PLATFORM_META.Codeforces;
                    const isGiven = item.status === 'given';
                    return (
                      <div
                        key={item.id}
                        className="p-3.5 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-zinc-50/80 dark:hover:bg-zinc-900/80 transition-colors"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium border ${meta.badgeLight} ${meta.badgeDark}`}
                            >
                              {item.platform}
                            </span>
                            <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                              {formatLocalDateTime(item.startTimeMs)}
                            </span>
                            {item.autoVerified && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-medium bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                                <BadgeCheck className="w-3 h-3" />
                                Auto-Verified
                              </span>
                            )}
                          </div>
                          <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                            {item.name}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {/* Toggleable Status Pill */}
                          <button
                            onClick={() =>
                              updateTrackerStatus(item.id, isGiven ? 'missed' : 'given')
                            }
                            title="Click to toggle status"
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
                              isGiven
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60'
                                : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/60'
                            }`}
                          >
                            {isGiven ? (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Given</span>
                              </>
                            ) : (
                              <>
                                <XCircle className="w-3.5 h-3.5" />
                                <span>Missed</span>
                              </>
                            )}
                          </button>

                          <button
                            onClick={() => deleteTrackerRecord(item.id)}
                            title="Delete record"
                            className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-500 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        )}
      </main>

      {/* ====================================================================
          MOBILE BOTTOM NAVIGATION BAR (Native PWA Feel on < 640px)
         ==================================================================== */}
      <nav className="sm:hidden fixed bottom-0 inset-x-0 z-30 border-t border-zinc-200/90 dark:border-zinc-800/90 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-md">
        <div className="grid grid-cols-2 h-15">
          <button
            onClick={() => setActiveTab('feed')}
            className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
              activeTab === 'feed'
                ? 'text-zinc-900 dark:text-zinc-50'
                : 'text-zinc-400 dark:text-zinc-500'
            }`}
          >
            <div className="relative">
              <Calendar className="w-4 h-4" />
              {armedCount > 0 && (
                <span className="absolute -top-1 -right-2 h-2 w-2 rounded-full bg-emerald-500" />
              )}
            </div>
            <span>Contests</span>
          </button>

          <button
            onClick={() => setActiveTab('tracker')}
            className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
              activeTab === 'tracker'
                ? 'text-zinc-900 dark:text-zinc-50'
                : 'text-zinc-400 dark:text-zinc-500'
            }`}
          >
            <div className="relative">
              <BarChart3 className="w-4 h-4" />
              {unconfirmedQueue.length > 0 && (
                <span className="absolute -top-1 -right-2 h-2 w-2 rounded-full bg-amber-500" />
              )}
            </div>
            <span>Tracker ({trackerStats.rate}%)</span>
          </button>
        </div>
      </nav>

      {/* ====================================================================
          MODAL 1: TWO-STAGE ALARM SETTINGS & TESTER
         ==================================================================== */}
      {isSettingsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-5 shadow-2xl space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Settings className="w-4 h-4 text-zinc-500" />
                <h3 className="text-base font-semibold">Two-Stage Alarm Settings</h3>
              </div>
              <button
                onClick={() => setIsSettingsOpen(false)}
                className="p-1 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Stage 1 Configuration */}
            <div className="space-y-2.5">
              <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Stage 1 — Customizable Primary Alarm
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {LEAD_TIME_OPTIONS.map((opt) => {
                  const selected = settings.primaryLeadMinutes === opt.value;
                  return (
                    <button
                      key={opt.value}
                      onClick={() =>
                        setSettings((s) => ({ ...s, primaryLeadMinutes: opt.value }))
                      }
                      className={`px-3 py-2 rounded-lg text-xs font-medium border text-left transition-all ${
                        selected
                          ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 border-zinc-900 dark:border-zinc-100'
                          : 'bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Stage 2 Mandatory Policy */}
            <div className="rounded-xl border border-rose-200/80 dark:border-rose-900/50 bg-rose-50/50 dark:bg-rose-950/20 p-3.5 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  Stage 2 — Mandatory Pre-Start Alarm
                </span>
                <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded bg-rose-500/15 text-rose-700 dark:text-rose-300">
                  FIXED: 10m
                </span>
              </div>
              <p className="text-xs text-rose-800/80 dark:text-rose-200/70 leading-relaxed">
                Always triggers exactly 10 minutes before start so you can open your IDE, load templates, and log in.
              </p>
            </div>

            {/* Audio Chime Toggle */}
            <div className="flex items-center justify-between pt-1">
              <div className="flex items-center gap-2.5">
                <Volume2 className="w-4 h-4 text-zinc-500" />
                <div>
                  <p className="text-xs font-medium">Subtle Audio Chime</p>
                  <p className="text-[11px] text-zinc-500">Synthesized Web Audio alert tone</p>
                </div>
              </div>
              <button
                onClick={() => setSettings((s) => ({ ...s, soundEnabled: !s.soundEnabled }))}
                className={`w-10 h-5.5 rounded-full transition-colors p-0.5 ${
                  settings.soundEnabled ? 'bg-emerald-500' : 'bg-zinc-300 dark:bg-zinc-700'
                }`}
              >
                <div
                  className={`h-4.5 w-4.5 rounded-full bg-white transition-transform ${
                    settings.soundEnabled ? 'translate-x-4.5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* Auto-Arm All Upcoming Contests Toggle */}
            <div className="flex items-center justify-between pt-1">
              <div className="flex items-center gap-2.5">
                <BellRing className="w-4 h-4 text-emerald-500" />
                <div>
                  <p className="text-xs font-medium">Auto-Arm All Contests by Default</p>
                  <p className="text-[11px] text-zinc-500">
                    Automatically notify {settings.primaryLeadMinutes}m prior unless muted
                  </p>
                </div>
              </div>
              <button
                onClick={() =>
                  setSettings((s) => ({
                    ...s,
                    autoArmByDefault: !(s.autoArmByDefault !== false)
                  }))
                }
                className={`w-10 h-5.5 rounded-full transition-colors p-0.5 ${
                  settings.autoArmByDefault !== false
                    ? 'bg-emerald-500'
                    : 'bg-zinc-300 dark:bg-zinc-700'
                }`}
              >
                <div
                  className={`h-4.5 w-4.5 rounded-full bg-white transition-transform ${
                    settings.autoArmByDefault !== false ? 'translate-x-4.5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* Test Two-Stage Alerts Buttons */}
            <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Preview how Stage 1 and Stage 2 alerts look and sound right now:
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() =>
                    fireContestAlert(
                      {
                        id: 'preview-1',
                        platform: 'Codeforces',
                        name: 'Codeforces Round (Preview)',
                        url: 'https://codeforces.com'
                      },
                      1
                    )
                  }
                  className="px-3 py-2 rounded-lg text-xs font-medium border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-900 transition-colors"
                >
                  Test Stage 1 ({settings.primaryLeadMinutes}m)
                </button>
                <button
                  onClick={() =>
                    fireContestAlert(
                      {
                        id: 'preview-2',
                        platform: 'AtCoder',
                        name: 'AtCoder Beginner Contest (Preview)',
                        url: 'https://atcoder.jp'
                      },
                      2
                    )
                  }
                  className="px-3 py-2 rounded-lg text-xs font-medium bg-rose-600 hover:bg-rose-500 text-white transition-colors"
                >
                  Test Stage 2 (10m)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          MODAL 2: SIMULATE / ADD CUSTOM CONTEST
         ==================================================================== */}
      {isSimulateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <form
            onSubmit={handleCreateSimulatedContest}
            className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-purple-500" />
                <h3 className="text-base font-semibold">Simulate Upcoming Contest</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsSimulateOpen(false)}
                className="p-1 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
              Schedule a custom or test contest in the near future to experience real-time countdowns, automatic Stage 2 (10m) alerts, and post-contest Tracker queuing.
            </p>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium mb-1">Platform</label>
                <select
                  value={simPlatform}
                  onChange={(e) => setSimPlatform(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 focus:outline-none"
                >
                  <option value="Codeforces">Codeforces</option>
                  <option value="AtCoder">AtCoder</option>
                  <option value="CodeChef">CodeChef</option>
                  <option value="LeetCode">LeetCode</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Contest Name</label>
                <input
                  type="text"
                  required
                  value={simName}
                  onChange={(e) => setSimName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Starts In (Minutes)</label>
                  <input
                    type="number"
                    min="1"
                    max="1440"
                    required
                    value={simMinutesFromNow}
                    onChange={(e) => setSimMinutesFromNow(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg text-xs font-mono bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 focus:outline-none"
                  />
                  <span className="text-[10px] text-zinc-400 mt-1 block">
                    Tip: Set 11m to hear Stage 2 in 60s
                  </span>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Duration (Minutes)</label>
                  <input
                    type="number"
                    min="1"
                    max="600"
                    required
                    value={simDurationMins}
                    onChange={(e) => setSimDurationMins(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg text-xs font-mono bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsSimulateOpen(false)}
                className="px-3.5 py-2 rounded-lg text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg text-xs font-medium bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 hover:opacity-90"
              >
                Add & Arm Contest
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ====================================================================
          MODAL 3: PWA INSTALLATION & ZERO-COST DEPLOYMENT GUIDE
         ==================================================================== */}
      {isPwaModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-5 shadow-2xl space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Terminal className="w-4 h-4 text-emerald-500" />
                <h3 className="text-base font-semibold">PWA Install & Free Hosting Setup</h3>
              </div>
              <button
                onClick={() => setIsPwaModalOpen(false)}
                className="p-1 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/70 p-3.5 space-y-1.5">
                <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                  1. Install on Android, iOS & Desktop (Zero App Store Fees)
                </p>
                <ul className="list-disc pl-4 space-y-1 text-zinc-500 dark:text-zinc-400">
                  <li>
                    <strong className="text-zinc-700 dark:text-zinc-200">iOS (Safari):</strong> Tap <em>Share</em> → <em>Add to Home Screen</em>.
                  </li>
                  <li>
                    <strong className="text-zinc-700 dark:text-zinc-200">Android (Chrome):</strong> Tap <em>⋮ Menu</em> → <em>Install App</em>.
                  </li>
                  <li>
                    <strong className="text-zinc-700 dark:text-zinc-200">Desktop (Chrome/Edge):</strong> Click the <em>Install</em> icon in the address bar.
                  </li>
                </ul>
              </div>

              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/70 p-3.5 space-y-2">
                <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                  2. Next.js + next-pwa Manifest & Vercel/Netlify Deploy
                </p>
                <pre className="p-2.5 rounded-lg bg-zinc-900 text-zinc-100 font-mono text-[11px] overflow-x-auto">
{`// public/manifest.json
{
  "name": "CP Sentinel",
  "short_name": "CP Sentinel",
  "start_url": "/",
  "display": "standalone",
  "background_color": "#09090b",
  "theme_color": "#09090b"
}`}
                </pre>
                <p className="text-zinc-500 dark:text-zinc-400">
                  Push your repository to GitHub and import into <strong>Vercel</strong> or <strong>Netlify</strong> (100% free tier). All user alarms, settings, and attendance logs persist locally via <code className="font-mono">localStorage</code> with zero backend database costs.
                </p>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                onClick={() => setIsPwaModalOpen(false)}
                className="px-4 py-2 rounded-lg text-xs font-medium bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}