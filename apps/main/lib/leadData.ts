// Static data for the lead forms: countries with their calling codes, Nigerian states, and the option lists.
// Shared by the browser forms and the server, so both validate against exactly the same values.

/** ISO 3166-1 alpha-2 country → international calling code (NANP countries all share "1"). */
const DIAL =
  "AD:376,AE:971,AF:93,AG:1,AI:1,AL:355,AM:374,AO:244,AR:54,AS:1,AT:43,AU:61,AW:297,AX:358,AZ:994,BA:387,BB:1,BD:880,BE:32," +
  "BF:226,BG:359,BH:973,BI:257,BJ:229,BL:590,BM:1,BN:673,BO:591,BQ:599,BR:55,BS:1,BT:975,BW:267,BY:375,BZ:501,CA:1,CC:61," +
  "CD:243,CF:236,CG:242,CH:41,CI:225,CK:682,CL:56,CM:237,CN:86,CO:57,CR:506,CU:53,CV:238,CW:599,CX:61,CY:357,CZ:420,DE:49," +
  "DJ:253,DK:45,DM:1,DO:1,DZ:213,EC:593,EE:372,EG:20,EH:212,ER:291,ES:34,ET:251,FI:358,FJ:679,FK:500,FM:691,FO:298,FR:33," +
  "GA:241,GB:44,GD:1,GE:995,GF:594,GG:44,GH:233,GI:350,GL:299,GM:220,GN:224,GP:590,GQ:240,GR:30,GT:502,GU:1,GW:245,GY:592," +
  "HK:852,HN:504,HR:385,HT:509,HU:36,ID:62,IE:353,IL:972,IM:44,IN:91,IO:246,IQ:964,IR:98,IS:354,IT:39,JE:44,JM:1,JO:962," +
  "JP:81,KE:254,KG:996,KH:855,KI:686,KM:269,KN:1,KP:850,KR:82,KW:965,KY:1,KZ:7,LA:856,LB:961,LC:1,LI:423,LK:94,LR:231," +
  "LS:266,LT:370,LU:352,LV:371,LY:218,MA:212,MC:377,MD:373,ME:382,MF:590,MG:261,MH:692,MK:389,ML:223,MM:95,MN:976,MO:853," +
  "MP:1,MQ:596,MR:222,MS:1,MT:356,MU:230,MV:960,MW:265,MX:52,MY:60,MZ:258,NA:264,NC:687,NE:227,NF:672,NG:234,NI:505,NL:31," +
  "NO:47,NP:977,NR:674,NU:683,NZ:64,OM:968,PA:507,PE:51,PF:689,PG:675,PH:63,PK:92,PL:48,PM:508,PR:1,PS:970,PT:351,PW:680," +
  "PY:595,QA:974,RE:262,RO:40,RS:381,RU:7,RW:250,SA:966,SB:677,SC:248,SD:249,SE:46,SG:65,SH:290,SI:386,SJ:47,SK:421,SL:232," +
  "SM:378,SN:221,SO:252,SR:597,SS:211,ST:239,SV:503,SX:1,SY:963,SZ:268,TC:1,TD:235,TG:228,TH:66,TJ:992,TK:690,TL:670,TM:993," +
  "TN:216,TO:676,TR:90,TT:1,TV:688,TW:886,TZ:255,UA:380,UG:256,US:1,UY:598,UZ:998,VA:379,VC:1,VE:58,VG:1,VI:1,VN:84,VU:678," +
  "WF:681,WS:685,XK:383,YE:967,YT:262,ZA:27,ZM:260,ZW:263";

export const COUNTRY_DIAL: Readonly<Record<string, string>> = Object.fromEntries(DIAL.split(",").map((p) => p.split(":") as [string, string]));
export const COUNTRY_CODES: readonly string[] = Object.keys(COUNTRY_DIAL);

/** Every assigned calling code, for checking that a number starts with a real one. */
export const CALLING_CODES: ReadonlySet<string> = new Set(Object.values(COUNTRY_DIAL));

/** The country's name in English, for display. */
export const countryName = (iso: string): string => {
  try {
    return new Intl.DisplayNames(["en"], { type: "region" }).of(iso) ?? iso;
  } catch {
    return iso;
  }
};

/** Countries sorted by name, with Nigeria first (most of the audience). */
export const countryOptions = (): { code: string; name: string; dial: string }[] =>
  COUNTRY_CODES.map((code) => ({ code, name: countryName(code), dial: COUNTRY_DIAL[code] })).sort((a, b) =>
    a.code === "NG" ? -1 : b.code === "NG" ? 1 : a.name.localeCompare(b.name),
  );

export const NG_STATES: readonly string[] = [
  "Abia", "Adamawa", "Akwa Ibom", "Anambra", "Bauchi", "Bayelsa", "Benue", "Borno", "Cross River", "Delta", "Ebonyi", "Edo",
  "Ekiti", "Enugu", "FCT (Abuja)", "Gombe", "Imo", "Jigawa", "Kaduna", "Kano", "Katsina", "Kebbi", "Kogi", "Kwara", "Lagos",
  "Nasarawa", "Niger", "Ogun", "Ondo", "Osun", "Oyo", "Plateau", "Rivers", "Sokoto", "Taraba", "Yobe", "Zamfara",
];

export const AGE_BRACKETS = ["18-24", "25-34", "35-44", "45-54", "55+"] as const;
export type AgeBracket = (typeof AGE_BRACKETS)[number];

export const HEARD_FROM = [
  { key: "seminar", label: "Seminar" },
  { key: "whatsapp", label: "WhatsApp" },
  { key: "facebook_ad", label: "Facebook Ad" },
  { key: "leader_referral", label: "Leader Referral" },
  { key: "telegram", label: "Telegram" },
  { key: "other", label: "Other" },
] as const;
export type HeardFrom = (typeof HEARD_FROM)[number]["key"];

/** Channel tags used in tracked links (?src=). Anything else URL-safe is kept as its own tag. */
export const CHANNELS = ["whatsapp", "facebook", "telegram", "seminar", "door2door", "direct"] as const;

export const LEAD_STATUSES = [
  { key: "new_lead", label: "New lead" },
  { key: "contacted", label: "Contacted" },
  { key: "qualified", label: "Qualified" },
  { key: "onboarding", label: "Onboarding" },
  { key: "converted", label: "Converted" },
  { key: "lost", label: "Lost" },
] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number]["key"];
/** Statuses that still need a closer's attention. */
export const OPEN_STATUSES: readonly LeadStatus[] = ["new_lead", "contacted", "qualified", "onboarding"];

export const LEAD_QUALITIES = ["unrated", "hot", "warm", "cold"] as const;
export type LeadQuality = (typeof LEAD_QUALITIES)[number];

/** A referrer keeps the credit for this long after they were attached to a lead. */
export const ATTRIBUTION_LOCK_DAYS = 30;
export const ATTRIBUTION_LOCK_MS = ATTRIBUTION_LOCK_DAYS * 24 * 60 * 60 * 1000;
