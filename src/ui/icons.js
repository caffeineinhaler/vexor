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
