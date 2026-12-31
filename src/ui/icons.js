import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bell,
  Camera,
  Check,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Compass,
  Download,
  FileText,
  LifeBuoy,
  Lock,
  LogOut,
  MapPin,
  Monitor,
  Moon,
  Navigation,
  Phone,
  Plus,
  QrCode,
  Radio,
  RotateCcw,
  ScanLine,
  Search,
  Send,
  Settings,
  Shield,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Users,
  User,
  Wifi,
  WifiOff,
  X
} from 'lucide';

const ICONS = {
  activity: Activity,
  alert: AlertTriangle,
  arrowRight: ArrowRight,
  bell: Bell,
  camera: Camera,
  check: Check,
  checkCircle: CheckCircle2,
  chevronRight: ChevronRight,
  clipboard: ClipboardCheck,
  compass: Compass,
  download: Download,
  file: FileText,
  lifeBuoy: LifeBuoy,
  lock: Lock,
  logOut: LogOut,
  map: MapPin,
  monitor: Monitor,
  moon: Moon,
  navigation: Navigation,
  phone: Phone,
  plus: Plus,
  qr: QrCode,
  radio: Radio,
  reset: RotateCcw,
  scan: ScanLine,
  search: Search,
  send: Send,
  settings: Settings,
  shield: Shield,
  shieldAlert: ShieldAlert,
  sliders: SlidersHorizontal,
  sparkles: Sparkles,
  sun: Sun,
  user: User,
  users: Users,
  wifi: Wifi,
  wifiOff: WifiOff,
  x: X
};

export function esc(str) {
  return String(str ?? '').replace(/[&<>"']/g, (ch) =>
    ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    })[ch]
  );
}

function renderNode([tag, attrs]) {
  const attrStr = Object.entries(attrs || {})
    .map(([k, v]) => `${k}="${esc(v)}"`)
    .join(' ');
  return `<${tag} ${attrStr}/>`;
}

export function icon(name, extraClass = '') {
  const nodes = ICONS[name] || ICONS.shield;
  const cls = extraClass ? `icon ${extraClass}` : 'icon';
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${nodes.map(renderNode).join('')}</svg>`;
}

/**
 * Bespoke Vexor brand emblem: kinetic V prism + cyan/azure/violet plasma core.
 */
export function vexorLogo(idSuffix = 'nav') {
  const bgId = `vxBg-${idSuffix}`;
  const mainId = `vxMain-${idSuffix}`;
  const bladeId = `vxBlade-${idSuffix}`;
  return `<svg class="vexor-mark" viewBox="0 0 128 128" role="img" aria-label="Vexor logo">
    <defs>
      <linearGradient id="${bgId}" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#09090F"/>
        <stop offset="55%" stop-color="#0F172A"/>
        <stop offset="100%" stop-color="#1E1B4B"/>
      </linearGradient>
      <linearGradient id="${mainId}" x1="15%" y1="10%" x2="85%" y2="95%">
        <stop offset="0%" stop-color="#00F5D4"/>
        <stop offset="48%" stop-color="#0071E3"/>
        <stop offset="100%" stop-color="#8B5CF6"/>
      </linearGradient>
      <linearGradient id="${bladeId}" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#FFFFFF"/>
        <stop offset="100%" stop-color="#A5F3FC"/>
      </linearGradient>
    </defs>
    <rect width="128" height="128" rx="30" fill="url(#${bgId})"/>
    <rect x="4" y="4" width="120" height="120" rx="27" fill="none" stroke="url(#${mainId})" stroke-opacity="0.35" stroke-width="2"/>
    <path d="M26 34 L64 98 L102 34 L86 34 L64 72 L42 34 Z" fill="url(#${mainId})"/>
    <path d="M35 34 L64 83 L93 34 L84 34 L64 68 L44 34 Z" fill="url(#${bladeId})" fill-opacity="0.92"/>
    <circle cx="64" cy="36" r="7" fill="url(#${mainId})"/>
    <circle cx="64" cy="36" r="3.2" fill="#FFFFFF"/>
  </svg>`;
}
