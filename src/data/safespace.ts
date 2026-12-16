// SafeSpace: the single source of truth for everything the website says about SafeSpace.
//
// SafeSpace is NOT sold on the website (no Zephyr app is). Customers download the Android app here,
// get a 14-day free trial with every feature, and subscribe (R25/month, PayFast) inside the app.
// The catalogue row in Supabase is overridden by these values (see lib/catalog.ts), so the
// website can never show a price, feature or buying route that doesn't match the app.
//
// When a new app version is released: upload the APK to the private download bucket, then update `version`,
// `releaseDate`, `apkSizeMb` and `sha256` below.

export const SAFESPACE = {
  slug: 'safespace',
  name: 'SafeSpace',
  tagline: 'One press. Five seconds. Your trusted contacts are alerted.',

  // true = the download box says "New version coming soon" instead of offering the file.
  // Use it when the current version has a serious fault (last used 16 December 2026 for 1.0.1).
  downloadPaused: false as boolean,

  // Download (always the latest version; the file name stays the same for every release).
  version: '1.0.2',
  releaseDate: '16 December 2026',
  apkSizeMb: 28,
  sha256: '5720764ae67393e9c225096aca006380b52921dba393df8735bada9666c64ab5',

  // Pricing (must match the app: server app_config price_cents=2500, trial_days=14).
  priceLabel: 'Free 14-day trial · then R25/month',
  pricePerMonth: 'R25',
  trialDays: 14,

  privacyUrl: 'https://marvelous-sorbet-738f4a.netlify.app/privacy.html',
  deleteAccountUrl: 'https://marvelous-sorbet-738f4a.netlify.app/privacy.html#delete-account',

  // Short summary used on product cards and listings.
  description:
    'A personal safety app for Android, built for South Africa. Press the panic button – or press Volume-Up five times, even with the phone locked and the screen off – and after a five-second countdown your trusted contacts receive an SMS with a private link to follow your live location.\n\n' +
    'Download it free from this page. Every feature is unlocked for 14 days, then R25 a month, paid securely inside the app. The panic button, live tracking and one emergency contact keep working even without a subscription.',

  // Short feature list used on cards.
  cardFeatures: [
    'Panic button and five-press Volume-Up shortcut',
    'Live location link for your trusted contacts',
    'Nearby police, hospitals and clinics',
  ],
} as const;

/** What the app actually does (version 1.0.2). Keep this list true – only add features that ship in the app. */
export const SAFESPACE_FEATURES: { title: string; text: string }[] = [
  { title: 'Panic button with a 5-second countdown', text: 'One press starts the alert. The countdown gives you time to cancel if you pressed it by mistake. You can choose 10 seconds instead.' },
  { title: 'Volume-Up shortcut: five presses', text: 'Press Volume-Up five times quickly to start an alert without opening SafeSpace – it works with the phone locked and the screen off. A small SafeSpace notification stays on so your phone keeps listening for the presses. You can switch the shortcut off.' },
  { title: 'Panic button in your swipe-down panel', text: 'Add a SafeSpace panic button next to your Wi-Fi and torch buttons, and start an alert with one tap.' },
  { title: 'Accident detection (optional)', text: 'Switch it on in the app. If your phone detects a possible accident, SafeSpace asks if you are OK and alerts your contacts if you don’t respond.' },
  { title: 'SMS alerts to up to 10 contacts', text: 'Your contacts get your name, the alert and a private live-tracking link. If our server can’t send the SMS, your phone sends it directly.' },
  { title: 'Live location tracking page', text: 'Contacts follow your location on a map in their browser – no app needed – with your battery level. The link stops working when you end the emergency, or after 24 hours.' },
  { title: 'Low-battery and arrival updates', text: 'Contacts are told if your battery is running low. If you set a destination, the tracking page shows them when you arrive.' },
  { title: 'Medical summary (optional)', text: 'Blood type, allergies, medical notes and medical aid can be included in the alert so helpers know what to tell paramedics. You can switch this off.' },
  { title: 'End safely with fingerprint or PIN', text: 'An emergency can only be ended with your fingerprint or phone PIN (or your date of birth as a fallback), so nobody else can quietly switch it off.' },
  { title: 'Nearby help map', text: 'Find the nearest police stations, hospitals, clinics and safe places to wait, with one-tap directions and calling. The map can be viewed for 5 minutes a day, with no limit during an emergency; the list of places always works.' },
  { title: 'Encrypted Vault', text: 'Save photos, videos, voice recordings and notes as evidence. They are encrypted and stay on your phone.' },
  { title: 'Alerts for SafeSpace users', text: 'If one of your contacts also uses SafeSpace, their phone gets an alarm-style notification as well as the SMS.' },
  { title: 'Emergency history', text: 'See your past alerts: when they started, how long they lasted and how they ended.' },
];

/** Free vs subscribed, exactly as the app enforces it. */
export const SAFESPACE_PLANS = {
  free: ['Panic button, Volume-Up shortcut and accident detection', 'Live location tracking page', 'Alerts to your top-priority emergency contact'],
  full: ['Everything in the free version', 'Up to 10 emergency contacts', 'Nearby help map', 'Encrypted Vault', 'Emergency history', 'Nearby help assistant'],
};

export const SAFESPACE_REQUIREMENTS: { label: string; value: string }[] = [
  { label: 'Device', value: 'Android phone (not available for iPhone)' },
  { label: 'Android version', value: 'Android 8.0 (Oreo) or newer' },
  { label: 'Processor', value: 'ARM (32-bit or 64-bit) – this covers practically all Android phones' },
  { label: 'Google services', value: 'Google Play services and a Google account are required (used for sign-in, location and notifications). Phones without Google services, such as recent Huawei models, are not supported.' },
  { label: 'Download size', value: `${SAFESPACE.apkSizeMb} MB` },
  { label: 'Storage', value: 'At least 150 MB free (the app, map cache and anything you save in the Vault)' },
  { label: 'Memory (RAM)', value: '2 GB or more recommended' },
  { label: 'Location', value: 'GPS / location services switched on' },
  { label: 'Connection', value: 'Mobile data or Wi-Fi for live tracking. A SIM card with airtime lets your phone send the alert SMS itself (standard SMS rates apply).' },
  { label: 'Optional', value: 'Fingerprint sensor (otherwise your phone PIN is used); camera and microphone for the Vault' },
];

export const SAFESPACE_INSTALL_STEPS: string[] = [
  'On your Android phone, open this page and <b>sign in</b> to your Zephyr account – or create one for free (name, email and password). You come straight back here.',
  'Tap <b>Download SafeSpace</b>. Your browser downloads the app file (SafeSpace.apk).',
  'When the download finishes, tap <b>Open</b> (or open it from your notifications or the <b>Downloads</b> folder).',
  'Android asks whether to allow installs from your browser. Tap <b>Settings</b>, switch on <b>Allow from this source</b>, then go back.',
  'Tap <b>Install</b>. If Google Play Protect shows a warning about an unknown app, tap <b>More details → Install anyway</b>. This appears for any app installed outside the Play Store.',
  'Open SafeSpace, sign in with Google and follow the setup: your details, your emergency contacts and the permissions, which are explained one at a time.',
  'The Volume-Up shortcut is on from the start. If the Home screen says <b>Finish setup</b>, tap <b>Set up</b> and allow what it asks for, so the countdown and its <b>Cancel</b> button can appear on your lock screen.',
  'After installing, you can delete SafeSpace.apk from your Downloads folder to free up space – the app stays installed.',
];

export const SAFESPACE_FAQ: { q: string; a: string }[] = [
  { q: 'How much does SafeSpace cost?', a: 'Downloading is free and every feature is unlocked for 14 days. After that, a subscription is R25 per month, paid inside the app through PayFast (card details go to PayFast, never to us). There is no once-off price and nothing is charged during the trial unless you subscribe.' },
  { q: 'What happens if I don’t subscribe after the trial?', a: 'The panic button, Volume-Up shortcut, accident detection, live tracking and alerts to your top-priority contact keep working for free. The map, Vault, history, assistant and extra contacts are locked until you subscribe. The app reminds you two days before the trial ends.' },
  { q: 'How do I cancel?', a: 'In the app: <b>Profile → Subscription → Cancel subscription</b>. You keep full access until the end of the month you’ve paid for, and no further payments are taken.' },
  { q: 'Why do I need a Zephyr account to download?', a: 'Downloads are for registered customers only. The account is free. Inside the app you then sign in with Google – that is where your trial and subscription live.' },
  { q: 'Can I buy SafeSpace on the website?', a: 'No – SafeSpace is downloaded from this page and the subscription is taken out inside the app, so it’s always linked to the account on your phone.' },
  { q: 'Is it on the Google Play Store or for iPhone?', a: 'Not at the moment. SafeSpace is available for Android only, as a direct download from this page.' },
  { q: 'Why does my phone warn me when installing?', a: 'Android shows a warning for every app that doesn’t come from the Play Store. SafeSpace is published by Zephyr Consulting (Pty) Ltd and only downloads from this website. Never install a SafeSpace file sent to you by someone else.' },
  { q: 'Can the download install straight away without saving a file?', a: 'No – Android always downloads the app file first and then installs it. Once SafeSpace is installed, you can delete the SafeSpace.apk file from Downloads.' },
  { q: 'How do I get updates?', a: 'SafeSpace tells you when a new version is out: a message when you open the app, a notification, and an <b>Update</b> button on the Home screen. Tap <b>Update</b>, open the downloaded file, then tap <b>Install</b> – your account, contacts and settings are kept. You can also download the latest version from this page at any time.' },
  { q: 'Do my contacts need the app?', a: 'No. They receive an SMS and open the tracking link in any browser. If they also use SafeSpace, they get an extra alarm-style notification.' },
  { q: 'Does SafeSpace track me all the time?', a: 'No. Your location is only sent during an active emergency (and briefly when you search the map for nearby help). The small SafeSpace notification you see at other times only means your phone is listening for five Volume-Up presses. Location history from an emergency is deleted after 7 days.' },
  { q: 'Is SafeSpace an emergency service?', a: 'No. SafeSpace alerts the people you choose. It doesn’t contact the police or an ambulance for you. In danger, also call <b>10111</b> (SAPS), <b>112</b> from a cell phone, or <b>10177</b> (ambulance and fire).' },
  { q: 'How do I delete my account?', a: 'In the app: <b>Profile → Delete account &amp; erase data</b>. Or email <a href="mailto:info@zephyrconsulting.co.za">info@zephyrconsulting.co.za</a> from the Google address you signed in with.' },
];
