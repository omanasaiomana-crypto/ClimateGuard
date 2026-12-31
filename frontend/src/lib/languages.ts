import type { ScheduledLanguage } from './types'

export interface LanguageMeta {
  code: ScheduledLanguage
  name: string
  nativeName: string
  script: string
  region: string
  isPrimaryGhat: boolean
}

export const OFFICIAL_INDIAN_LANGUAGES: LanguageMeta[] = [
  // Primary regional languages for Karnataka Western Ghats & Southern Corridors
  { code: 'kn', name: 'Kannada', nativeName: 'ಕನ್ನಡ', script: 'Kannada', region: 'Karnataka Western Ghats (State Language)', isPrimaryGhat: true },
  { code: 'en', name: 'English', nativeName: 'English', script: 'Latin', region: 'Official Working Language / National', isPrimaryGhat: true },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', script: 'Devanagari', region: 'National Coordination / Union', isPrimaryGhat: true },
  { code: 'kok', name: 'Konkani', nativeName: 'कोंकणी / ಕೊಂಕಣಿ', script: 'Devanagari / Kannada', region: 'Coastal Western Ghats / Karwar / Mangaluru', isPrimaryGhat: true },
  { code: 'ml', name: 'Malayalam', nativeName: 'മലയാളം', script: 'Malayalam', region: 'Kodagu / Wayanad Inter-state Corridor', isPrimaryGhat: true },
  { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்', script: 'Tamil', region: 'Southern Ghats & Interstate Transit', isPrimaryGhat: true },
  { code: 'te', name: 'Telugu', nativeName: 'తెలుగు', script: 'Telugu', region: 'Deccan Corridor Transit', isPrimaryGhat: true },
  { code: 'mr', name: 'Marathi', nativeName: 'मराठी', script: 'Devanagari', region: 'Northern Western Ghats / Belagavi', isPrimaryGhat: true },

  // Remaining 8th Schedule Official Languages
  { code: 'as', name: 'Assamese', nativeName: 'অসমীয়া', script: 'Bengali-Assamese', region: 'Eastern Himalayan Corridors', isPrimaryGhat: false },
  { code: 'bn', name: 'Bengali', nativeName: 'বাংলা', script: 'Bengali', region: 'Eastern Region / NDRF Deployments', isPrimaryGhat: false },
  { code: 'brx', name: 'Bodo', nativeName: 'बर’', script: 'Devanagari', region: 'Assam / Bodoland', isPrimaryGhat: false },
  { code: 'doi', name: 'Dogri', nativeName: 'डोगरी', script: 'Devanagari', region: 'Jammu & Kashmir Hills', isPrimaryGhat: false },
  { code: 'gu', name: 'Gujarati', nativeName: 'ગુજરાતી', script: 'Gujarati', region: 'Western Coastal Corridor', isPrimaryGhat: false },
  { code: 'ks', name: 'Kashmiri', nativeName: 'کٲشُر / कॉशुर', script: 'Perso-Arabic / Devanagari', region: 'Himalayan Ridge', isPrimaryGhat: false },
  { code: 'mai', name: 'Maithili', nativeName: 'मैथिली', script: 'Devanagari', region: 'Bihar / Terai Corridor', isPrimaryGhat: false },
  { code: 'mni', name: 'Manipuri', nativeName: 'মৈতৈলোন্', script: 'Meitei Mayek / Bengali', region: 'Manipur / Northeast Hills', isPrimaryGhat: false },
  { code: 'ne', name: 'Nepali', nativeName: 'नेपाली', script: 'Devanagari', region: 'Sikkim / Darjeeling Ridge', isPrimaryGhat: false },
  { code: 'or', name: 'Odia', nativeName: 'ଓଡ଼ିଆ', script: 'Odia', region: 'Eastern Ghats Corridor', isPrimaryGhat: false },
  { code: 'pa', name: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ', script: 'Gurmukhi', region: 'Northern Plains / Transit', isPrimaryGhat: false },
  { code: 'sa', name: 'Sanskrit', nativeName: 'संस्कृतम्', script: 'Devanagari', region: 'Classical Language of India', isPrimaryGhat: false },
  { code: 'sat', name: 'Santali', nativeName: 'ᱥᱟᱱᱛᱟᱲᱤ', script: 'Ol Chiki', region: 'Jharkhand / Chota Nagpur Hills', isPrimaryGhat: false },
  { code: 'sd', name: 'Sindhi', nativeName: 'سنڌي / सिंधी', script: 'Perso-Arabic / Devanagari', region: 'Western Region', isPrimaryGhat: false },
  { code: 'ur', name: 'Urdu', nativeName: 'اُردُو', script: 'Perso-Arabic', region: 'Nationwide Coordination', isPrimaryGhat: false },
]

// 22-Language Full Translation Dictionary for Alert 101 (Sakleshpur / Shiradi Ghat Red Alert)
export const SAKLESHPUR_ALERT_22_LANGUAGES: Record<ScheduledLanguage, string> = {
  en: '[SEVERE landslide risk] Sakleshpur, Shiradi Ghat: torrential rain may trigger active slope failure and debris runout. Avoid NH-75 and stream corridors. Move to Higher Primary School if advised by officials. Helpline 1070/112.',
  kn: '[ಅತಿ ತೀವ್ರ ಭೂಕುಸಿತ ಎಚ್ಚರಿಕೆ] ಸಕಲೇಶಪುರ, ಶಿರಾಡಿ ಘಾಟ್: ನಿರಂತರ ಭಾರಿ ಮಳೆಯಿಂದಾಗಿ ಹಠಾತ್ ಭೂಕುಸಿತದ ಅಪಾಯವಿದೆ. ಎನ್‌ಎಚ್-75 ರಸ್ತೆಯಲ್ಲಿ ಸಂಚಾರ ನಿರ್ಬಂಧಿಸಲಾಗಿದೆ. ಸುರಕ್ಷಿತ ಆಶ್ರಯ ತಾಣಗಳಿಗೆ ತೆರಳಿ. ಸಹಾಯವಾಣಿ 1070/112.',
  hi: '[अति गंभीर भूस्खलन चेतावनी] सकलेशपुर, शिराडी घाट: अत्यधिक मूसलाधार बारिश के कारण ढलान टूटने और मलबे के बहाव का गंभीर खतरा है। एनएच-75 से दूर रहें। हेल्पलाइन 1070/112.',
  kok: '[अति गंभीर लँडस्लाइड शिटकावणी] सकलेशपूर, शिराडी घाट: मुसळधार पावसामुळे दरड कोसळपाची शक्यता आसा. एनएच-७५ रस्त्यार वचप टाळा. हेल्पलाईन १०७०/११२.',
  ml: '[തീവ്ര ഉരുൾപൊട്ടൽ മുന്നറിയിപ്പ്] സക്ലേഷ്പുർ, ശിരാടി ഘാട്ട്: കനത്ത മഴയിൽ ഉരുൾപൊട്ടലിന് സാധ്യതയുണ്ട്. എൻഎച്ച്-75 വഴിയുള്ള യാത്ര ഒഴിവാക്കുക. ഹെൽപ്പ് ലൈൻ: 1070/112.',
  ta: '[மிகக் கடுமையான நிலச்சரிவு எச்சரிக்கை] சக்லேஷ்புரா, சிராடி காட்: கனமழையால் நிலச்சரிவு மற்றும் பாறை சரிவு அபாயம் உள்ளது. என்எச்-75 பாதையை தவிர்க்கவும். உதவி எண் 1070/112.',
  te: '[తీవ్ర కొండచరియల ప్రమాద హెచ్చరిక] సకలేశ్‌పూర్, షిరాడి ఘాట్: భారీ వర్షాల వల్ల కొండచరియలు విరిగిపడే ప్రమాదం ఉంది. ఎన్‌హెచ్-75 ప్రయాణాన్ని నివారించండి. హెల్ప్‌లైన్ 1070/112.',
  mr: '[अति तीव्र दरड कोसळण्याची चेतावणी] सकलेशपूर, शिराडी घाट: मुसळधार पावसामुळे दरड कोसळण्याचा धोका निर्माण झाला आहे. एनएच-७५ महामार्गावरून प्रवास टाळा. हेल्पलाईन १०७०/११२.',
  bn: '[মারাত্মক ভূমিধস সতর্কতা] সকলেশপুর, শিরাডি ঘাট: ভারী বৃষ্টির কারণে ভূমিধসের তীব্র ঝুঁকি রয়েছে। এনএইচ-৭৫ এড়িয়ে চলুন। হেল্পলাইন ১০৭০/১১২।',
  gu: '[અતિ ગંભીર ભૂસ્ખલન ચેતવણી] સકલેશપુર, શિરાડી ઘાટ: ભારે વરસાદથી ભેખડો ધસી પડવાનો ગંભીર ખતરો છે. NH-75 પર જવાનું ટાળો. હેલ્પલાઇન 1070/112.',
  or: '[ଅତ୍ୟନ୍ତ ଗୁରୁତର ଭୂସ୍ଖଳନ ଚେତାବନୀ] ସକଲେଶପୁର, ଶିରାଡି ଘାଟ: ପ୍ରବଳ ବର୍ଷା ଯୋଗୁଁ ଭୂସ୍ଖଳନର ବିପଦ ରହିଛି। NH-75 ରୁ ଦୂରେଇ ରୁହନ୍ତୁ। ହେଲ୍ପଲାଇନ 1070/112।',
  pa: '[ਬਹੁਤ ਗੰਭੀਰ ਜ਼ਮੀਨ ਖਿਸਕਣ ਚੇਤਾਵਨੀ] ਸਕਲੇਸ਼ਪੁਰ, ਸ਼ਿਰਾਡੀ ਘਾਟ: ਭਾਰੀ ਮੀਂਹ ਕਾਰਨ ਜ਼ਮੀਨ ਖਿਸਕਣ ਦਾ ਖ਼ਤਰਾ ਹੈ। NH-75 \'ਤੇ ਜਾਣ ਤੋਂ ਬਚੋ। ਹੈਲਪਲਾਈਨ 1070/112।',
  as: '[অতি জটিল ভূমিস্খলন সতৰ্কবাণী] সকলেশপুৰ, শিৰাডী ঘাট: প্ৰবল বৰষুণৰ ফলত ভূমিস্খলনৰ সম্ভাৱনা আছে। NH-75 পৰিহাৰ কৰক। হেল্পলাইন ১০৭০/১১২।',
  ur: '[شدید لینڈ سلائیڈنگ الرٹ] سکلیش پور، شیراڈی گھاٹ: شدید بارش کی وجہ سے لینڈ سلائیڈنگ کا شدید خطرہ ہے۔ این ایچ-75 سے گریز کریں۔ ہیلپ لائن 1070/112۔',
  sa: '[अतिगम्भीरं भूस्खलन-सङ्केतः] सकलेशपुरम्, शिराडी घाट: अतिवृष्टेः कारणात् भूस्खलनस्य महद् भयं वर्तते। राष्ट्रियमार्ग-७५ गमनं त्यजन्तु। सहायता-क्रमाङ्कः १०७०/११२।',
  ne: '[अति जोखिम पहिरो चेतावनी] सकलेशपुर, शिराडी घाट: भारी वर्षाका कारण पहिरोको उच्च जोखिम छ। NH-75 बाट यात्रा नगर्नुहोस्। हेल्पलाइन १०७०/११२।',
  ks: '[شٔدیٖد زٔمیٖن کھٔسٕنٕچ چیتانوی] سکلیش پوٗر: لٔگاتار روٗد پؠنہٕ کنۍ چھُ لیند سلایڈُک خٔطرٕ۔ این ایچ-75 پؠٹھ گژھنہٕ نِش پرہیز کٔرِو۔ ہیلپ لاین 1070/112۔',
  mai: '[अति गंभीर भूस्खलन चेतावनी] सकलेशपुर, शिराडी घाट: मूसलाधार बारिश सं भूस्खलनक भारी खतरा अछि। NH-75 सं दूर रहू। हेल्पलाइन 1070/112।',
  mni: '[য়াম্না কনবা চীং মরুম থুংবগী চেকশিন-ৱা] সকলেশপুর: নোং কন্না চুবনা মরম ওইদুনা চীং মরুম থুংবগী অশোইব লৈরে। NH-75 থাদোকউ। হেল্পলাইন 1070/112।',
  brx: '[गोख्रों हा खनाय सांग्रांथि] सकलेशपुर: गोख्रों अखाजों हा खनायनि गिथावना खैफोद दं। NH-75 लामायाव थांनोगोनां जानाङा। हेल्पलाइन 1070/112।',
  sat: '[ᱟᱹᱰᱤ ᱵᱚᱛᱚᱨᱟᱱ ᱦᱟᱥᱟ ᱫᱷᱟᱹᱥᱩᱨ ᱦᱩᱥᱤᱭᱟᱹᱨ] ᱥᱟᱠᱞᱮᱥᱯᱩᱨ: ᱡᱟᱹᱲᱤ ᱠᱷᱟᱹᱛᱤᱨ ᱦᱟᱥᱟ ᱫᱷᱟᱹᱥᱩᱨ ᱨᱮᱱᱟᱜ ᱵᱚᱛᱚᱨ ᱢᱮᱱᱟᱜᱼᱟ᱾ NH-75 ᱠᱷᱚᱱ ᱥᱟᱦᱟᱨᱮ ᱛᱟᱦᱮᱸᱱ ᱯᱮ᱾ ᱦᱮᱞᱯᱞᱟᱭᱤᱱ 1070/112᱾',
  doi: '[मत्त गंभीर भूस्खलन चेतावनी] सकलेशपुर: भरी बरखा कन्नै पहाड़ी खिसकने दा खतरा ऐ। NH-75 पर जाने थमां बचो। हेल्पलाइन 1070/112।',
  sd: '[تمام سخت لينڊ سلائيڊنگ چتاءُ] سڪليش پور: سخت برسات سبب لينڊ سلائيڊنگ جو خطرو آهي. NH-75 کان پاسو ڪريو. هيلپ لائن 1070/112.',
}

// 22-Language Full Translation Dictionary for Alert 102 (Charmadi Ghat Orange Alert)
export const CHARMADI_ALERT_22_LANGUAGES: Record<ScheduledLanguage, string> = {
  en: '[HIGH landslide risk] Charmadi Ghat: tension cracks reported near Hairpin 7. Saturated soil conditions. Heavy vehicle movement suspended. Monitor local advisories.',
  kn: '[ಹೆಚ್ಚಿನ ಭೂಕುಸಿತ ಎಚ್ಚರಿಕೆ] ಚಾರ್ಮಾಡಿ ಘಾಟ್: ಹೇರ್‌ಪಿನ್ ತಿರುವು 7 ರ ಬಳಿ ಬಿರುಕುಗಳು ಕಂಡುಬಂದಿವೆ. ಭಾರಿ ವಾಹನ ಸಂಚಾರ ಸ್ಥಗಿತಗೊಳಿಸಲಾಗಿದೆ. ಸ್ಥಳೀಯ ಎಚ್ಚರಿಕೆಗಳನ್ನು ಗಮನಿಸಿ.',
  hi: '[उच्च भूस्खलन चेतावनी] चारमाडी घाट: हेयरपिन 7 के पास दरारें देखी गई हैं। भारी वाहनों का आवागमन रोक दिया गया है।',
  kok: '[उच्च लँडस्लाइड शिटकावणी] चार्मडी घाट: वळण ७ कडेन भेगा दिसल्यात. जड वाहनांची येरादारी बंद आसा.',
  ml: '[ഉയർന്ന ഉരുൾപൊട്ടൽ ജാഗ്രത] ചാർമാടി ഘാട്ട്: ഹെയർപിൻ വളവ് 7-ന് സമീപം വിള്ളലുകൾ കണ്ടെത്തി. ഭാരവാഹന ഗതാഗതം നിർത്തിവെച്ചു.',
  ta: '[அதிவிரைவு நிலச்சரிவு எச்சரிக்கை] சார்மாடி காட்: கொண்டை ஊசி வளைவு 7 அருகே விரிசல்கள். கனரக வாகனங்கள் தடை செய்யப்பட்டுள்ளன.',
  te: '[అధిక కొండచరియల ప్రమాదం] చార్మాడి ఘాట్: హెయిర్‌పిన్ మలుపు 7 వద్ద పగుళ్లు. భారీ వాహనాల రాకపోకలు నిలిపివేయబడ్డాయి.',
  mr: '[उच्च दरड कोसळण्याची सूचना] चारमाडी घाट: हेअरपिन ७ जवळ तडे गेले आहेत. अवजड वाहनांची वाहतूक बंद करण्यात आली आहे.',
  bn: '[উচ্চ ভূমিধস সতর্কতা] চারমাডি ঘাট: হেয়ারপিন ৭-এর কাছে ফাটল দেখা গেছে। ভারী যানবাহন চলাচল বন্ধ।',
  gu: '[ઉચ્ચ ભૂસ્ખલન જોખમ] ચારમાડી ઘાટ: હેરપિન વળાંક 7 પાસે તિરાડો જોવા મળી છે. ભારે વાહનોની અવરજવર સ્થગિત.',
  or: '[ଉଚ୍ଚ ଭୂସ୍ଖଳନ ଚେତାବନୀ] ଚାରମାଡି ଘାଟ: ହେୟାରପିନ୍ ୭ ନିକଟରେ ଫାଟ ଦେଖାଯାଇଛି। ଭାରୀ ଯାନ ଚଳାଚଳ ବନ୍ଦ।',
  pa: '[ਉੱਚ ਜ਼ਮੀਨ ਖਿਸਕਣ ਚੇਤਾਵਨੀ] ਚਾਰਮਾਡੀ ਘਾਟ: ਹੇਅਰਪਿਨ 7 ਕੋਲ ਤਰੇੜਾਂ ਪਾਈਆਂ ਗਈਆਂ। ਭਾਰੀ ਵਾਹਨਾਂ ਦੀ ਆਵਾਜਾਈ ਰੋਕ ਦਿੱਤੀ ਗਈ।',
  as: '[উচ্চ ভূমিস্খলন আশংকা] চাৰমাডী ঘাট: হেয়াৰপিন ৭ৰ ওচৰত ফাট মেলা দেখা গৈছে। গধুৰ যান-বাহন চলাচল বন্ধ।',
  ur: '[ہائی لینڈ سلائیڈنگ خطرہ] چارماڈی گھاٹ: ہیئر پن موڑ 7 کے قریب دراڑیں دیکھی گئی ہیں۔ بھاری ٹریفک معطل۔',
  sa: '[उच्च-भूस्खलन-सङ्केतः] चारमाडी घाट: सप्तमे आवर्तने विदारणं दृष्टम्। भारयुक्त-वाहनानां गमनं निषिद्धम्।',
  ne: '[उच्च पहिरो चेतावनी] चारमाडी घाट: घुम्ती ७ नजिकै जमिन चर्किएको छ। ठूला सवारी साधन आवतजावत बन्द।',
  ks: '[تھۆد لیند سلایڈُک خٔطرٕ] چارماڈی گھاٹ: ہیئر پِن 7 نِش دراڑہٕ وٕچھنہٕ آمژٕ۔ بٔڑؠ گاڑؠن ہُنٛد سفر بنٛد۔',
  mai: '[उच्च भूस्खलन खतरा] चारमाडी घाट: हेयरपिन 7 क लग दरार देखल गेल अछि। भारी गाड़ीक आवागमन रोकल गेल।',
  mni: '[চীং মরুম থুংবগী অৱাংবা অশোইব] চারমাডি ঘাট: হেয়ারপিন ৭ ময়াদ ফাটপা উরে। চাউরবা গারী চত্থোক-চৎশিন থিংখ্রে।',
  brx: '[गोख्रों हा खनायनि गिथावना] चारमाडी घाट: हेयरपिन 7 सेराव हा बाजिनाय नुदों। गिलिर गारि दावबायनायखौ बन्द खालामनाय जादों।',
  sat: '[ᱩᱥᱩᱞ ᱦᱟᱥᱟ ᱫᱷᱟᱹᱥᱩᱨ ᱵᱚᱛᱚᱨ] ᱪᱟᱨᱢᱟᱰᱤ ᱜᱷᱟᱴ: ᱦᱮᱭᱟᱨᱯᱤᱱ ᱗ ᱥᱩᱨ ᱨᱮ ᱪᱮᱛᱟᱱ ᱵᱮᱱᱟᱣ ᱧᱮᱞ ᱟᱠᱟᱱᱟ᱾ ᱵᱷᱟᱹᱨᱤ ᱜᱟᱹᱰᱤ ᱪᱟᱞᱟᱣ ᱵᱚᱸᱫᱽ ᱟᱠᱟᱱᱟ᱾',
  doi: '[उच्च भूस्खलन खतरा] चारमाडी घाट: मोड़ 7 कोला दरार नजर आई ऐ। बड्डे गड्डियें दी आवाजाही रोकी दित्ती गेई ऐ।',
  sd: '[تمام وڏو لينڊ سلائيڊنگ خطرو] چارماڊي گھاٽ: موڙ 7 ويجھو ڏار پئجي ويا آهن. وڏين گاڏين جو اچڻ وڃڻ بند.',
}

export function getAlertMessage(alertId: number, lang: ScheduledLanguage): string {
  if (alertId === 102) {
    return CHARMADI_ALERT_22_LANGUAGES[lang] || CHARMADI_ALERT_22_LANGUAGES.en
  }
  return SAKLESHPUR_ALERT_22_LANGUAGES[lang] || SAKLESHPUR_ALERT_22_LANGUAGES.en
}
