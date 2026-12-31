var latitude, longitude;
var weekt2;
var weekrh2;
var weekprecipitation;
var weekprob;
var weekwind10;
var weekradiation;
var weekcloud; // %, only for the drawing
var forecastStartHour; // index of the current hour in the forecast arrays
var forecastBase; // the time of index 0 in the forecast arrays (ms)
var units = defaultUnits(); // "metric" (°C, km/h) or "imperial" (°F, mph), what the user sees in the inputs

// The drying model: a wet cloth on the middle clothesline, the last one to dry. None of these numbers was measured on
// laundry yet; to fit them, weigh an item when it is dry, after the spin, and every half hour on the line.
var SUN_FACTOR = 0.25; // part of the sun radiation that each side of the cloth takes (it hangs vertically and reflects part of it)
var LATENT_HEAT = 2.45e6; // J/kg, energy to evaporate 1 kg of water
var SUBLIMATION_HEAT = 2.83e6; // J/kg, energy to turn 1 kg of ice into vapor
var AIR_HEAT = 1006; // J/(kg*K), heat capacity of air
var AIR_DENSITY = 1.2; // kg/(m*m*m)
var MIDDLE_WIND = 0.5; // part of the wind that gets to the middle clotheslines
var MIDDLE_RADIATION = 0.5; // part of the heat radiation from the surroundings there: the clothes around are cold too
var TURBULENCE = 1.25; // the wind is not smooth: between 1 (laminar flow) and 1.5
var CLOTH_LENGTH = 0.5; // m, a garment along the wind
var LINE_LENGTH = 2; // m, clothes along the wind
var LINE_GAP = 0.2; // m, between clotheslines
var STILL_AIR = 0.1; // m/s, the air always moves a little between the clothes
var SPIN_MOISTURE = 0.6; // kg of water in 1 kg of dry cloth after the spin
var CRITICAL_MOISTURE = 0.3; // below it the drying slows down
var DRY_MARGIN = 0.02; // the cloth feels dry this close to the moisture it keeps in the air around it
var HUMID_HOUR = 2; // %, an hour this much more humid than the average of the next 24 hours is a humid hour
var DAMP_MOISTURE = 0.125; // laundry that is as dry as humid air allows, but with more than this, still feels a little damp

var messages = {
   rain: {
      en: "It looks like it will rain before the laundry has a chance to dry. If you don’t have a roof or cover, it might be a good idea to wait before doing the laundry.",
      he: "נראה שירד גשם לפני שהכביסה תספיק להתייבש. אם אין לכם גג או כיסוי, כדאי לחכות עם הכביסה.",
      de: "Es sieht so aus, als würde es regnen, bevor die Wäsche trocken ist. Wenn Sie kein Dach und keine Abdeckung haben, warten Sie mit dem Waschen besser noch.",
      it: "Sembra che pioverà prima che il bucato si asciughi. Se non hai una tettoia o una copertura, forse è meglio aspettare a fare il bucato.",
      es: "Parece que lloverá antes de que la ropa se seque. Si no tienes un techo o una cubierta, quizá sea mejor esperar para lavar.",
      pt: "Parece que vai chover antes de a roupa secar. Se você não tiver um telhado ou uma cobertura, talvez seja melhor esperar para lavar.",
      fr: "Il semble qu’il va pleuvoir avant que le linge ait le temps de sécher. Si vous n’avez pas de toit ou d’abri, mieux vaut peut-être attendre pour faire la lessive.",
      ja: "洗濯物が乾く前に雨が降りそうです。屋根やカバーがない場合は、洗濯を待ったほうがよいかもしれません。",
      pl: "Wygląda na to, że zacznie padać, zanim pranie wyschnie. Jeśli nie masz dachu ani osłony, lepiej poczekać z praniem.",
      el: "Φαίνεται ότι θα βρέξει πριν στεγνώσουν τα ρούχα. Αν δεν έχετε στέγαστρο ή κάλυμμα, ίσως είναι καλύτερα να περιμένετε με την μπουγάδα.",
      tr: "Çamaşır kurumadan yağmur yağacak gibi görünüyor. Çatınız veya örtünüz yoksa çamaşırı yıkamak için beklemek daha iyi olabilir.",
      ar: "يبدو أن المطر سيهطل قبل أن يجف الغسيل. إذا لم يكن لديك سقف أو غطاء، فقد يكون من الأفضل الانتظار قبل الغسيل.",
      tl: "Mukhang uulan bago matuyo ang labada. Kung wala kang bubong o silungan, baka mas mabuting maghintay muna bago maglaba.",
      hi: "लगता है कपड़े सूखने से पहले बारिश होगी। अगर आपके पास छत या ढकने की जगह नहीं है, तो कपड़े धोने के लिए रुकना बेहतर हो सकता है।",
      id: "Sepertinya akan hujan sebelum cucian kering. Jika Anda tidak punya atap atau penutup, mungkin lebih baik menunda mencuci.",
      vi: "Có vẻ trời sẽ mưa trước khi đồ kịp khô. Nếu chỗ phơi không có mái che, có lẽ nên đợi rồi hãy giặt.",
      th: "ดูเหมือนว่าฝนจะตกก่อนผ้าแห้ง ถ้าไม่มีหลังคาหรือที่กันฝน อาจรอไปก่อนแล้วค่อยซักผ้า",
      nl: "Het ziet ernaar uit dat het gaat regenen voordat de was droog is. Heb je geen overkapping of afdakje, wacht dan liever nog even met wassen.",
      zh: "看起来衣服还没晾干就会下雨。如果没有屋檐或遮雨棚，最好晚点再洗衣服。",
      "zh-tw": "看起來衣服還沒曬乾就會下雨。如果沒有屋簷或遮雨棚，最好晚一點再洗衣服。",
      ru: "Похоже, дождь начнётся раньше, чем бельё успеет высохнуть. Если у вас нет навеса или крыши, возможно, со стиркой лучше подождать.",
      uk: "Схоже, дощ піде раніше, ніж білизна встигне висохнути. Якщо у вас немає даху чи накриття, можливо, з пранням краще зачекати.",
      ko: "빨래가 마르기 전에 비가 올 것 같습니다. 지붕이나 가림막이 없다면 빨래를 조금 미루는 것이 좋겠습니다.",
      ur: "لگتا ہے کپڑے سوکھنے سے پہلے بارش ہو جائے گی۔ اگر آپ کے پاس چھت یا شیڈ نہیں ہے تو بہتر ہوگا کہ کپڑے دھونے کے لیے کچھ انتظار کر لیں۔",
      bn: "মনে হচ্ছে কাপড় শুকানোর আগেই বৃষ্টি নামবে। ছাদ বা ছাউনি না থাকলে কাপড় ধোয়ার আগে একটু অপেক্ষা করাই ভালো।"
   },
   rainstart: {
      en: "The rain is expected to start around {0}.",
      he: "הגשם צפוי להתחיל בסביבות {0}.",
      de: "Voraussichtlicher Regenbeginn: {0}.",
      it: "Inizio previsto della pioggia: {0}.",
      es: "Inicio previsto de la lluvia: {0}.",
      pt: "Início previsto da chuva: {0}.",
      fr: "Début prévu de la pluie : {0}.",
      ja: "雨の降り始め予想：{0}。",
      pl: "Przewidywany początek deszczu: {0}.",
      el: "Αναμενόμενη έναρξη βροχής: {0}.",
      tr: "Yağmurun beklenen başlangıcı: {0}.",
      ar: "بدء المطر المتوقع: {0}.",
      tl: "Inaasahang magsisimula ang ulan: {0}.",
      hi: "बारिश शुरू होने का अनुमानित समय: {0}।",
      id: "Hujan diperkirakan mulai: {0}.",
      vi: "Dự kiến bắt đầu mưa: khoảng {0}.",
      th: "คาดว่าฝนจะเริ่มตกประมาณ: {0}",
      nl: "De regen begint naar verwachting rond {0}.",
      zh: "预计开始下雨时间：{0}。",
      "zh-tw": "預計開始下雨時間：{0}。",
      ru: "Ожидаемое начало дождя: {0}.",
      uk: "Дощ очікується приблизно: {0}.",
      ko: "비 시작 예상 시각: {0}.",
      ur: "بارش شروع ہونے کا متوقع وقت: {0}۔",
      bn: "বৃষ্টি শুরু হওয়ার আনুমানিক সময়: {0}।"
   },
   rainprob: {
      en: "Highest chance of rain while drying: {0}%.",
      he: "הסיכוי הגבוה ביותר לגשם בזמן הייבוש: {0}%.",
      de: "Höchste Regenwahrscheinlichkeit während des Trocknens: {0} %.",
      it: "Probabilità di pioggia più alta durante l'asciugatura: {0}%.",
      es: "Mayor probabilidad de lluvia durante el secado: {0} %.",
      pt: "Maior probabilidade de chuva durante a secagem: {0}%.",
      fr: "Plus forte probabilité de pluie pendant le séchage : {0} %.",
      ja: "乾くまでの最大降水確率：{0}%。",
      pl: "Najwyższe prawdopodobieństwo deszczu w czasie schnięcia: {0}%.",
      el: "Μεγαλύτερη πιθανότητα βροχής κατά το στέγνωμα: {0}%.",
      tr: "Kuruma sırasındaki en yüksek yağış olasılığı: %{0}.",
      ar: "أعلى احتمال للمطر خلال التجفيف: {0}%.",
      tl: "Pinakamataas na tsansa ng ulan habang nagpapatuyo: {0}%.",
      hi: "सूखने के दौरान बारिश की सबसे ज़्यादा संभावना: {0}%।",
      id: "Peluang hujan tertinggi selama pengeringan: {0}%.",
      vi: "Khả năng mưa cao nhất trong lúc phơi: {0}%.",
      th: "โอกาสเกิดฝนสูงสุดระหว่างตากผ้า: {0}%",
      nl: "Grootste kans op regen tijdens het drogen: {0}%.",
      zh: "晾衣期间最高降雨概率：{0}%。",
      "zh-tw": "曬衣期間最高降雨機率：{0}%。",
      ru: "Наибольшая вероятность дождя за время сушки: {0}%.",
      uk: "Найвища ймовірність дощу за час сушіння: {0}%.",
      ko: "건조 중 최고 강수 확률: {0}%.",
      ur: "سوکھنے کے دوران بارش کا سب سے زیادہ امکان: {0}%۔",
      bn: "শুকানোর সময়ে বৃষ্টির সর্বোচ্চ সম্ভাবনা: {0}%।"
   },
   dryby: {
      en: "The laundry should be dry around {0}.",
      he: "הכביסה צפויה להתייבש בסביבות {0}.",
      de: "Die Wäsche ist voraussichtlich trocken: {0}.",
      it: "Il bucato dovrebbe essere asciutto: {0}.",
      es: "La ropa debería estar seca: {0}.",
      pt: "A roupa deve estar seca: {0}.",
      fr: "Le linge devrait être sec : {0}.",
      ja: "乾く見込み：{0}。",
      pl: "Pranie powinno być suche: {0}.",
      el: "Τα ρούχα αναμένεται να στεγνώσουν: {0}.",
      tr: "Çamaşırın kuruması beklenen zaman: {0}.",
      ar: "من المتوقع أن يجف الغسيل: {0}.",
      tl: "Inaasahang tuyo na ang labada: {0}.",
      hi: "कपड़े सूखने का अनुमानित समय: {0}।",
      id: "Cucian diperkirakan kering: {0}.",
      vi: "Dự kiến đồ khô: khoảng {0}.",
      th: "คาดว่าผ้าจะแห้งประมาณ: {0}",
      nl: "De was is naar verwachting droog rond {0}.",
      zh: "预计晾干时间：{0}。",
      "zh-tw": "預計曬乾時間：{0}。",
      ru: "Ориентировочное время высыхания: {0}.",
      uk: "Білизна має висохнути приблизно: {0}.",
      ko: "빨래가 다 마르는 예상 시각: {0}.",
      ur: "کپڑے سوکھنے کا متوقع وقت: {0}۔",
      bn: "কাপড় শুকানোর আনুমানিক সময়: {0}।"
   },
   takedown: {
      en: "Take the laundry down by {0}, before the rain.",
      he: "כדאי להוריד את הכביסה עד {0}, לפני הגשם.",
      de: "Nehmen Sie die Wäsche vor dem Regen ab: spätestens {0}.",
      it: "Ritira il bucato prima della pioggia: entro {0}.",
      es: "Recoge la ropa antes de la lluvia: a más tardar {0}.",
      pt: "Recolha a roupa antes da chuva: até {0}.",
      fr: "Rentrez le linge avant la pluie : au plus tard {0}.",
      ja: "雨が降る前に、{0}までに取り込みましょう。",
      pl: "Zdejmij pranie przed deszczem: najpóźniej {0}.",
      el: "Μαζέψτε τα ρούχα πριν από τη βροχή: το αργότερο {0}.",
      tr: "Çamaşırı yağmurdan önce toplayın: en geç {0}.",
      ar: "أنزل الغسيل قبل المطر: في موعد أقصاه {0}.",
      tl: "Hanguin ang labada bago umulan: hanggang {0}.",
      hi: "बारिश से पहले कपड़े उतार लें: {0} तक।",
      id: "Angkat jemuran sebelum hujan: paling lambat {0}.",
      vi: "Hãy rút đồ vào trước khi mưa, chậm nhất: {0}.",
      th: "เก็บผ้าก่อนฝนตก ไม่เกิน: {0}",
      nl: "Haal de was vóór de regen binnen, uiterlijk {0}.",
      zh: "请在 {0} 前把衣服收回来，以免被雨淋湿。",
      "zh-tw": "請在 {0} 前把衣服收進來，以免淋到雨。",
      ru: "Снимите бельё до дождя, не позже чем: {0}.",
      uk: "Зніміть білизну до дощу, не пізніше: {0}.",
      ko: "비가 오기 전에 빨래를 걷으세요. 늦어도: {0}.",
      ur: "بارش سے پہلے کپڑے اتار لیں، زیادہ سے زیادہ: {0}۔",
      bn: "বৃষ্টির আগে কাপড় তুলে আনুন, সর্বশেষ: {0}।"
   },
   dryagain: {
      en: "If it stays out, it will be dry again around {0}.",
      he: "אם היא נשארת בחוץ, היא תתייבש שוב בסביבות {0}.",
      de: "Wenn sie hängen bleibt, ist sie wieder trocken: {0}.",
      it: "Se lo lasci fuori, sarà di nuovo asciutto: {0}.",
      es: "Si la dejas fuera, volverá a estar seca: {0}.",
      pt: "Se ficar no varal, vai estar seca de novo: {0}.",
      fr: "Si vous le laissez dehors, il sera de nouveau sec : {0}.",
      ja: "そのまま干しておくと、再び乾くのは{0}ごろです。",
      pl: "Jeśli zostanie na zewnątrz, znowu będzie suche: {0}.",
      el: "Αν μείνουν έξω, θα στεγνώσουν ξανά: {0}.",
      tr: "Dışarıda kalırsa yeniden kuruyacağı zaman: {0}.",
      ar: "إذا بقي في الخارج، فسيجف من جديد: {0}.",
      tl: "Kung maiiwan ito sa labas, tuyo na ulit ito sa: {0}.",
      hi: "अगर कपड़े बाहर ही रहें, तो वे फिर से सूख जाएँगे: {0}।",
      id: "Jika dibiarkan di luar, cucian akan kering lagi: {0}.",
      vi: "Nếu cứ để ngoài dây, đồ sẽ khô lại vào khoảng: {0}.",
      th: "ถ้ายังตากไว้ต่อ ผ้าจะแห้งอีกครั้งประมาณ: {0}",
      nl: "Blijft hij hangen, dan is hij weer droog rond {0}.",
      zh: "如果继续晾着，预计再次晾干时间：{0}。",
      "zh-tw": "如果繼續晾著，預計再次乾的時間：{0}。",
      ru: "Если оставить бельё висеть, оно снова высохнет ориентировочно: {0}.",
      uk: "Якщо залишити її висіти, вона знову висохне приблизно: {0}.",
      ko: "계속 널어 두면 다시 마르는 예상 시각: {0}.",
      ur: "اگر کپڑے باہر ہی رہیں تو دوبارہ سوکھنے کا متوقع وقت: {0}۔",
      bn: "বাইরে থাকলে আবার শুকানোর আনুমানিক সময়: {0}।"
   },
   frost: {
      en: "Below freezing the laundry freezes and dries slowly. Frozen laundry feels stiff and wet: check that it is dry after it thaws indoors.",
      he: "מתחת לאפס הכביסה קופאת ומתייבשת לאט. כביסה קפואה מרגישה נוקשה ורטובה: בודקים שהיא יבשה אחרי שהיא מפשירה בבית.",
      de: "Unter 0 °C gefriert die Wäsche und trocknet langsam. Gefrorene Wäsche fühlt sich steif und nass an: Prüfen Sie erst nach dem Auftauen in der Wohnung, ob sie trocken ist.",
      it: "Sotto 0 °C il bucato gela e si asciuga lentamente. Il bucato gelato sembra rigido e bagnato: controlla che sia asciutto dopo che si è scongelato in casa.",
      es: "Bajo 0 °C la ropa se congela y se seca despacio. La ropa congelada se siente rígida y mojada: comprueba si está seca cuando se descongele dentro de casa.",
      pt: "Abaixo de 0 °C a roupa congela e seca devagar. Roupa congelada parece dura e molhada: veja se está seca depois que descongelar dentro de casa.",
      fr: "En dessous de 0 °C, le linge gèle et sèche lentement. Le linge gelé paraît raide et mouillé : vérifiez qu’il est sec une fois dégelé à l’intérieur.",
      ja: "0 °C未満では洗濯物が凍り、ゆっくり乾きます。凍った洗濯物は硬く湿って感じるので、室内で解けてから乾いたか確かめましょう。",
      pl: "Poniżej 0 °C pranie zamarza i schnie powoli. Zamarznięte pranie jest sztywne i wydaje się mokre: sprawdź, czy jest suche, gdy rozmarznie w domu.",
      el: "Κάτω από 0 °C τα ρούχα παγώνουν και στεγνώνουν αργά. Τα παγωμένα ρούχα φαίνονται σκληρά και βρεγμένα: ελέγξτε αν στέγνωσαν αφού ξεπαγώσουν μέσα στο σπίτι.",
      tr: "0 °C'nin altında çamaşır donar ve yavaş kurur. Donmuş çamaşır sert ve ıslak hissettirir: içeride çözüldükten sonra kuru olup olmadığını kontrol edin.",
      ar: "تحت الصفر يتجمد الغسيل ويجف ببطء. الغسيل المتجمد يبدو قاسيًا ومبللًا: تأكد من جفافه بعد أن يذوب داخل البيت.",
      tl: "Kapag mababa sa 0 °C, nagyeyelo ang labada at mabagal matuyo. Matigas at parang basa ang nagyeyelong labada: tingnan kung tuyo na ito pagkatapos matunaw sa loob ng bahay.",
      hi: "0 °C से नीचे कपड़े जम जाते हैं और धीरे सूखते हैं। जमे हुए कपड़े सख़्त और गीले लगते हैं: घर के अंदर पिघलने के बाद देखें कि वे सूखे हैं या नहीं।",
      id: "Di bawah 0 °C cucian membeku dan kering perlahan. Cucian beku terasa kaku dan basah: periksa apakah sudah kering setelah mencair di dalam rumah.",
      vi: "Dưới 0 °C, đồ phơi sẽ đóng băng và khô chậm. Đồ bị đóng băng sờ vào thấy cứng và ướt: hãy kiểm tra lại sau khi đem vào nhà cho tan băng.",
      th: "เมื่ออุณหภูมิต่ำกว่าจุดเยือกแข็ง ผ้าจะแข็งตัวเป็นน้ำแข็งและแห้งช้า ผ้าที่แข็งตัวจะจับแล้วรู้สึกแข็งและเปียก ให้ตรวจว่าแห้งหรือยังหลังจากนำเข้าบ้านให้น้ำแข็งละลายแล้ว",
      nl: "Onder het vriespunt bevriest de was en droogt hij langzaam. Bevroren was voelt stijf en nat aan: controleer pas of hij droog is als hij binnen ontdooid is.",
      zh: "气温低于 0 °C 时，衣服会结冰，干得很慢。结冰的衣服摸起来又硬又湿：拿回室内解冻后再检查干了没有。",
      "zh-tw": "氣溫低於 0 °C 時，衣服會結冰，乾得很慢。結冰的衣服摸起來又硬又濕：拿回室內退冰後再檢查乾了沒。",
      ru: "На морозе бельё замерзает и сохнет медленно. Замёрзшее бельё на ощупь жёсткое и мокрое: проверяйте, сухое ли оно, после того как оно оттает в помещении.",
      uk: "На морозі білизна замерзає й сохне повільно. Замерзла білизна тверда й на дотик здається мокрою: перевірте, чи вона суха, коли вона відтане вдома.",
      ko: "영하에서는 빨래가 얼어서 천천히 마릅니다. 언 빨래는 뻣뻣하고 젖은 느낌이 나니, 실내에서 녹인 뒤 말랐는지 확인하세요.",
      ur: "نقطۂ انجماد سے نیچے کپڑے جم جاتے ہیں اور آہستہ سوکھتے ہیں۔ جمے ہوئے کپڑے اکڑے ہوئے اور گیلے لگتے ہیں: گھر کے اندر برف پگھلنے کے بعد دیکھ لیں کہ سوکھ گئے ہیں یا نہیں۔",
      bn: "হিমাঙ্কের নিচে কাপড় জমে যায় আর ধীরে শুকায়। জমে যাওয়া কাপড় শক্ত আর ভেজা লাগে: ঘরের ভেতরে বরফ গলার পর দেখে নিন শুকিয়েছে কি না।"
   },
   // the living clothesline (live.js)
   lmorning: {
      en: "This morning",
      he: "היום בבוקר",
      de: "Heute Morgen",
      it: "Stamattina",
      es: "Esta mañana",
      pt: "Hoje de manhã",
      fr: "Ce matin",
      ja: "今日の朝",
      pl: "Dziś rano",
      el: "Σήμερα το πρωί",
      tr: "Bu sabah",
      ar: "هذا الصباح",
      tl: "Ngayong umaga",
      hi: "आज सुबह",
      id: "Pagi ini",
      vi: "Sáng nay",
      th: "เช้านี้",
      nl: "Vanochtend",
      zh: "今天早上",
      "zh-tw": "今天早上",
      ru: "Сегодня утром",
      uk: "Сьогодні вранці",
      ko: "오늘 아침",
      ur: "آج صبح",
      bn: "আজ সকালে"
   },
   levening: {
      en: "This evening",
      he: "הערב",
      de: "Heute Abend",
      it: "Stasera",
      es: "Esta noche",
      pt: "Hoje à noite",
      fr: "Ce soir",
      ja: "今日の夜",
      pl: "Dziś wieczorem",
      el: "Σήμερα το βράδυ",
      tr: "Bu akşam",
      ar: "هذا المساء",
      tl: "Ngayong gabi",
      hi: "आज शाम",
      id: "Malam ini",
      vi: "Tối nay",
      th: "เย็นนี้",
      nl: "Vanavond",
      zh: "今天晚上",
      "zh-tw": "今天晚上",
      ru: "Сегодня вечером",
      uk: "Сьогодні ввечері",
      ko: "오늘 저녁",
      ur: "آج شام",
      bn: "আজ সন্ধ্যায়"
   },
   ltmorning: {
      en: "Tomorrow morning",
      he: "מחר בבוקר",
      de: "Morgen früh",
      it: "Domani mattina",
      es: "Mañana por la mañana",
      pt: "Amanhã de manhã",
      fr: "Demain matin",
      ja: "明日の朝",
      pl: "Jutro rano",
      el: "Αύριο το πρωί",
      tr: "Yarın sabah",
      ar: "غدًا صباحًا",
      tl: "Bukas ng umaga",
      hi: "कल सुबह",
      id: "Besok pagi",
      vi: "Sáng mai",
      th: "พรุ่งนี้เช้า",
      nl: "Morgenochtend",
      zh: "明天早上",
      "zh-tw": "明天早上",
      ru: "Завтра утром",
      uk: "Завтра вранці",
      ko: "내일 아침",
      ur: "کل صبح",
      bn: "কাল সকালে"
   },
   ltevening: {
      en: "Tomorrow evening",
      he: "מחר בערב",
      de: "Morgen Abend",
      it: "Domani sera",
      es: "Mañana por la noche",
      pt: "Amanhã à noite",
      fr: "Demain soir",
      ja: "明日の夜",
      pl: "Jutro wieczorem",
      el: "Αύριο το βράδυ",
      tr: "Yarın akşam",
      ar: "غدًا مساءً",
      tl: "Bukas ng gabi",
      hi: "कल शाम",
      id: "Besok malam",
      vi: "Tối mai",
      th: "พรุ่งนี้เย็น",
      nl: "Morgenavond",
      zh: "明天晚上",
      "zh-tw": "明天晚上",
      ru: "Завтра вечером",
      uk: "Завтра ввечері",
      ko: "내일 저녁",
      ur: "کل شام",
      bn: "কাল সন্ধ্যায়"
   },
   ldry: {
      en: "Dry at",
      he: "יבש ב",
      de: "Trocken um",
      it: "Asciutto alle",
      es: "Seca a las",
      pt: "Seca às",
      fr: "Sec à",
      ja: "乾く時刻",
      pl: "Suche o",
      el: "Στεγνά στις",
      tr: "Kuruma saati",
      ar: "يجف الساعة",
      tl: "Tuyo sa",
      hi: "सूखने का समय",
      id: "Kering pukul",
      vi: "Khô lúc",
      th: "แห้งเวลา",
      nl: "Droog om",
      zh: "晾干时间",
      "zh-tw": "曬乾時間",
      ru: "Высохнет:",
      uk: "Висохне:",
      ko: "마르는 시각",
      ur: "سوکھنے کا وقت",
      bn: "শুকানোর সময়"
   },
   lrain: {
      en: "Rain at",
      he: "גשם ב",
      de: "Regen um",
      it: "Pioggia alle",
      es: "Lluvia a las",
      pt: "Chuva às",
      fr: "Pluie à",
      ja: "雨の時刻",
      pl: "Deszcz o",
      el: "Βροχή στις",
      tr: "Yağmur saati",
      ar: "المطر الساعة",
      tl: "Uulan sa",
      hi: "बारिश का समय",
      id: "Hujan pukul",
      vi: "Mưa lúc",
      th: "ฝนตกเวลา",
      nl: "Regen om",
      zh: "下雨时间",
      "zh-tw": "下雨時間",
      ru: "Дождь:",
      uk: "Дощ:",
      ko: "비 오는 시각",
      ur: "بارش کا وقت",
      bn: "বৃষ্টির সময়"
   },
   lok: {
      en: "Will dry before the rain:",
      he: "יספיקו להתייבש לפני הגשם:",
      de: "Trocknet noch vor dem Regen:",
      it: "Si asciuga prima della pioggia:",
      es: "Se seca antes de la lluvia:",
      pt: "Seca antes da chuva:",
      fr: "Sec avant la pluie :",
      ja: "雨の前に乾くもの：",
      pl: "Wyschnie przed deszczem:",
      el: "Στεγνώνουν πριν από τη βροχή:",
      tr: "Yağmurdan önce kuruyanlar:",
      ar: "يجف قبل المطر:",
      tl: "Matutuyo bago umulan:",
      hi: "बारिश से पहले सूख जाएँगे:",
      id: "Kering sebelum hujan:",
      vi: "Khô trước khi mưa:",
      th: "แห้งทันก่อนฝนตก:",
      nl: "Droog vóór de regen:",
      zh: "下雨前能晾干：",
      "zh-tw": "下雨前會乾：",
      ru: "Высохнет до дождя:",
      uk: "Висохне до дощу:",
      ko: "비 오기 전에 마르는 것:",
      ur: "بارش سے پہلے سوکھ جائیں گے:",
      bn: "বৃষ্টির আগেই শুকাবে:"
   },
   lbetter: {
      en: "Better to hang:",
      he: "עדיף לתלות:",
      de: "Besser aufhängen:",
      it: "Meglio stendere:",
      es: "Mejor tender:",
      pt: "Melhor estender:",
      fr: "Mieux vaut étendre :",
      ja: "おすすめの干す時間：",
      pl: "Lepiej powiesić:",
      el: "Καλύτερα να απλώσετε:",
      tr: "Asmak için daha iyi zaman:",
      ar: "الأفضل أن تنشر:",
      tl: "Mas mabuting magsampay:",
      hi: "टाँगने का बेहतर समय:",
      id: "Lebih baik menjemur:",
      vi: "Nên phơi vào:",
      th: "ควรตาก:",
      nl: "Beter ophangen:",
      zh: "更适合晾的时间：",
      "zh-tw": "更適合曬的時間：",
      ru: "Лучше повесить:",
      uk: "Краще повісити:",
      ko: "널기 더 좋은 때:",
      ur: "لٹکانے کا بہتر وقت:",
      bn: "মেলার ভালো সময়:"
   },
   lempty: {
      en: "Choose what you hang",
      he: "בחרו מה תולים",
      de: "Wählen Sie, was Sie aufhängen",
      it: "Scegli cosa stendi",
      es: "Elige qué tiendes",
      pt: "Escolha o que vai estender",
      fr: "Choisissez ce que vous étendez",
      ja: "干すものを選んでください",
      pl: "Wybierz, co wieszasz",
      el: "Επιλέξτε τι απλώνετε",
      tr: "Ne astığınızı seçin",
      ar: "اختر ما ستنشره",
      tl: "Piliin ang isasampay",
      hi: "चुनें कि क्या टाँग रहे हैं",
      id: "Pilih yang Anda jemur",
      vi: "Chọn đồ bạn phơi",
      th: "เลือกผ้าที่จะตาก",
      nl: "Kies wat je ophangt",
      zh: "请选择要晾的衣物",
      "zh-tw": "請選擇要曬的衣物",
      ru: "Выберите, что вешаете",
      uk: "Виберіть, що вішаєте",
      ko: "널 빨래를 고르세요",
      ur: "چنیں کہ کیا لٹکا رہے ہیں",
      bn: "কী মেলছেন বেছে নিন"
   },
   lwhat: {
      en: "What are you hanging?",
      he: "מה תולים?",
      de: "Was hängen Sie auf?",
      it: "Cosa stendi?",
      es: "¿Qué tiendes?",
      pt: "O que você vai estender?",
      fr: "Qu’étendez-vous ?",
      ja: "何を干しますか？",
      pl: "Co wieszasz?",
      el: "Τι απλώνετε;",
      tr: "Ne asıyorsunuz?",
      ar: "ماذا ستنشر؟",
      tl: "Ano ang isasampay mo?",
      hi: "आप क्या टाँग रहे हैं?",
      id: "Apa yang Anda jemur?",
      vi: "Bạn phơi gì?",
      th: "จะตากอะไร?",
      nl: "Wat hang je op?",
      zh: "要晾什么？",
      "zh-tw": "要曬什麼？",
      ru: "Что вы вешаете?",
      uk: "Що ви вішаєте?",
      ko: "무엇을 너나요?",
      ur: "آپ کیا لٹکا رہے ہیں؟",
      bn: "কী মেলছেন?"
   },
   lother: {
      en: "Another time",
      he: "שעה אחרת",
      de: "Andere Zeit",
      it: "Altro orario",
      es: "Otra hora",
      pt: "Outro horário",
      fr: "Autre heure",
      ja: "別の時刻",
      pl: "Inna godzina",
      el: "Άλλη ώρα",
      tr: "Başka saat",
      ar: "وقت آخر",
      tl: "Ibang oras",
      hi: "दूसरा समय",
      id: "Waktu lain",
      vi: "Giờ khác",
      th: "เวลาอื่น",
      nl: "Andere tijd",
      zh: "其他时间",
      "zh-tw": "其他時間",
      ru: "Другое время",
      uk: "Інший час",
      ko: "다른 시각",
      ur: "کوئی اور وقت",
      bn: "অন্য সময়"
   },
   lsend: {
      en: "Send on WhatsApp",
      he: "שליחה לוואטסאפ",
      de: "Per WhatsApp senden",
      it: "Invia su WhatsApp",
      es: "Enviar por WhatsApp",
      pt: "Enviar pelo WhatsApp",
      fr: "Envoyer sur WhatsApp",
      ja: "WhatsAppで送る",
      pl: "Wyślij przez WhatsApp",
      el: "Αποστολή στο WhatsApp",
      tr: "WhatsApp ile gönder",
      ar: "إرسال عبر واتساب",
      tl: "Ipadala sa WhatsApp",
      hi: "WhatsApp पर भेजें",
      id: "Kirim lewat WhatsApp",
      vi: "Gửi qua WhatsApp",
      th: "ส่งทาง WhatsApp",
      nl: "Versturen via WhatsApp",
      zh: "通过 WhatsApp 发送",
      "zh-tw": "用 WhatsApp 傳送",
      ru: "Отправить в WhatsApp",
      uk: "Надіслати у WhatsApp",
      ko: "WhatsApp으로 보내기",
      ur: "واٹس ایپ پر بھیجیں",
      bn: "WhatsApp-এ পাঠান"
   },
   lmore: {
      en: "Enter the weather by hand",
      he: "הזנת מזג האוויר ביד",
      de: "Wetter selbst eingeben",
      it: "Inserisci il meteo a mano",
      es: "Introducir el tiempo a mano",
      pt: "Digitar o tempo manualmente",
      fr: "Saisir la météo à la main",
      ja: "天気を手入力する",
      pl: "Wpisz pogodę ręcznie",
      el: "Συμπληρώστε τον καιρό μόνοι σας",
      tr: "Hava durumunu elle girin",
      ar: "إدخال الطقس يدويًا",
      tl: "Ilagay ang panahon nang mano-mano",
      hi: "मौसम खुद भरें",
      id: "Isi cuaca sendiri",
      vi: "Tự nhập thời tiết",
      th: "กรอกสภาพอากาศเอง",
      nl: "Het weer zelf invullen",
      zh: "手动输入天气",
      "zh-tw": "手動輸入天氣",
      ru: "Ввести погоду вручную",
      uk: "Ввести погоду вручну",
      ko: "날씨 직접 입력",
      ur: "موسم خود درج کریں",
      bn: "আবহাওয়া নিজে লিখুন"
   },
   lplay: {
      en: "Play again",
      he: "להריץ שוב",
      de: "Noch einmal abspielen",
      it: "Riproduci di nuovo",
      es: "Reproducir otra vez",
      pt: "Reproduzir de novo",
      fr: "Rejouer",
      ja: "もう一度再生",
      pl: "Odtwórz ponownie",
      el: "Αναπαραγωγή ξανά",
      tr: "Yeniden oynat",
      ar: "تشغيل مرة أخرى",
      tl: "I-play ulit",
      hi: "फिर से चलाएँ",
      id: "Putar lagi",
      vi: "Phát lại",
      th: "เล่นอีกครั้ง",
      nl: "Opnieuw afspelen",
      zh: "再播放一次",
      "zh-tw": "再播放一次",
      ru: "Показать ещё раз",
      uk: "Показати ще раз",
      ko: "다시 재생",
      ur: "دوبارہ چلائیں",
      bn: "আবার চালান"
   },
   lwet: {
      en: "Gets wet",
      he: "יירטב",
      de: "Wird nass",
      it: "Si bagna",
      es: "Se moja",
      pt: "Vai molhar",
      fr: "Sera mouillé",
      ja: "ぬれます",
      pl: "Zmoknie",
      el: "Θα βραχεί",
      tr: "Islanır",
      ar: "سيبتل",
      tl: "Mababasa",
      hi: "भीग जाएगा",
      id: "Kehujanan",
      vi: "Sẽ bị ướt",
      th: "จะเปียก",
      nl: "Wordt nat",
      zh: "会淋湿",
      "zh-tw": "會淋濕",
      ru: "Намокнет",
      uk: "Намокне",
      ko: "젖어요",
      ur: "بھیگ جائے گا",
      bn: "ভিজে যাবে"
   },
   damp: {
      en: "The air is very humid, so the laundry will still feel a little damp. Finish drying it in a heated room before putting it away.",
      he: "האוויר לח מאוד, ולכן הכביסה עדיין תרגיש קצת לחה. כדאי לסיים את הייבוש בחדר מחומם לפני שמכניסים לארון.",
      de: "Die Luft ist sehr feucht, deshalb fühlt sich die Wäsche noch leicht klamm an. Trocknen Sie sie in einem geheizten Raum fertig, bevor Sie sie wegräumen.",
      it: "L’aria è molto umida, quindi il bucato resterà un po’ umido al tatto. Finisci di asciugarlo in una stanza riscaldata prima di riporlo.",
      es: "El aire es muy húmedo, así que la ropa aún se notará un poco húmeda. Termina de secarla en una habitación con calefacción antes de guardarla.",
      pt: "O ar está muito úmido, então a roupa ainda vai parecer um pouco úmida. Termine de secá-la em um cômodo aquecido antes de guardar.",
      fr: "L’air est très humide, le linge restera donc légèrement humide au toucher. Finissez de le sécher dans une pièce chauffée avant de le ranger.",
      ja: "空気がとても湿っているため、洗濯物は少し湿った感じが残ります。しまう前に、暖房した部屋で仕上げに乾かしましょう。",
      pl: "Powietrze jest bardzo wilgotne, więc pranie nadal będzie lekko wilgotne w dotyku. Dosusz je w ogrzewanym pomieszczeniu, zanim je schowasz.",
      el: "Ο αέρας είναι πολύ υγρός, γι’ αυτό τα ρούχα θα είναι ακόμα λίγο υγρά στην αφή. Στεγνώστε τα τελείως σε ζεστό δωμάτιο πριν τα φυλάξετε.",
      tr: "Hava çok nemli, bu yüzden çamaşır hâlâ hafif nemli hissedilir. Kaldırmadan önce ısıtılan bir odada kurutmayı tamamlayın.",
      ar: "الهواء رطب جدًا، لذلك سيبقى ملمس الغسيل رطبًا قليلًا. أكمل تجفيفه في غرفة مدفأة قبل وضعه في الخزانة.",
      tl: "Napakahalumigmig ng hangin, kaya medyo basa pa rin sa hipo ang labada. Tapusin ang pagpapatuyo sa mainit at tuyong silid bago itabi.",
      hi: "हवा में नमी बहुत ज़्यादा है, इसलिए कपड़े छूने पर थोड़े नम लगेंगे। अलमारी में रखने से पहले उन्हें किसी गर्म कमरे में पूरी तरह सुखा लें।",
      id: "Udara sangat lembap, jadi cucian masih akan terasa sedikit lembap. Keringkan sampai tuntas di ruangan yang hangat dan kering sebelum disimpan.",
      vi: "Không khí rất ẩm nên quần áo vẫn sẽ hơi ẩm khi chạm vào. Hãy phơi thêm trong phòng ấm và khô trước khi cất vào tủ.",
      th: "อากาศชื้นมาก ผ้าจึงยังรู้สึกชื้นเล็กน้อย ควรตากต่อในห้องที่อุ่นและแห้งก่อนเก็บเข้าตู้",
      nl: "De lucht is erg vochtig, dus de was voelt nog een beetje klam aan. Laat hem in een verwarmde kamer verder drogen voordat je hem opbergt.",
      zh: "空气非常潮湿，衣服摸起来仍会有点潮。收进衣柜前，请在温暖干燥的房间里彻底晾干。",
      "zh-tw": "空氣非常潮濕，衣服摸起來仍會有點潮。收進衣櫃前，請在溫暖乾燥的房間裡徹底晾乾。",
      ru: "Воздух очень влажный, поэтому бельё останется чуть влажным на ощупь. Досушите его в отапливаемой комнате, прежде чем убирать в шкаф.",
      uk: "Повітря дуже вологе, тому білизна ще буде трохи вологою на дотик. Досушіть її в опалюваній кімнаті, перш ніж ховати в шафу.",
      ko: "공기가 매우 습해서 빨래가 여전히 조금 눅눅하게 느껴집니다. 옷장에 넣기 전에 따뜻한 방에서 마저 말리세요.",
      ur: "ہوا میں نمی بہت زیادہ ہے، اس لیے کپڑے چھونے پر ہلکے نم محسوس ہوں گے۔ الماری میں رکھنے سے پہلے انہیں کسی گرم کمرے میں پوری طرح سکھا لیں۔",
      bn: "বাতাস খুব আর্দ্র, তাই কাপড় ছুঁলে একটু ভেজা ভেজা লাগবে। আলমারিতে রাখার আগে গরম ও শুকনো ঘরে পুরোপুরি শুকিয়ে নিন।"
   },
   windy: {
      en: "It looks like it will be windy. Please use extra clothespins (clothes pegs).",
      he: "נראה שתהיה רוח חזקה. כדאי להשתמש ביותר אטבי כביסה.",
      de: "Es sieht windig aus. Verwenden Sie mehr Wäscheklammern.",
      it: "Sembra che ci sarà vento. Usa più mollette.",
      es: "Parece que hará viento. Usa más pinzas.",
      pt: "Parece que vai ventar forte. Use mais prendedores.",
      fr: "Il semble qu’il va y avoir du vent. Utilisez plus de pinces à linge.",
      ja: "風が強くなりそうです。洗濯ばさみを多めに使いましょう。",
      pl: "Zapowiada się silny wiatr. Użyj więcej klamerek.",
      el: "Φαίνεται ότι θα φυσάει δυνατά. Χρησιμοποιήστε περισσότερα μανταλάκια.",
      tr: "Rüzgarlı olacak gibi görünüyor. Daha fazla mandal kullanın.",
      ar: "يبدو أن الرياح ستكون قوية. استخدم مشابك أكثر.",
      tl: "Mukhang mahangin. Gumamit ng mas maraming sipit.",
      hi: "लगता है तेज़ हवा चलेगी। ज़्यादा चिमटियाँ लगाएँ।",
      id: "Sepertinya akan berangin kencang. Gunakan lebih banyak jepitan.",
      vi: "Có vẻ trời sẽ có gió. Hãy dùng thêm kẹp phơi đồ.",
      th: "ดูเหมือนว่าลมจะแรง ควรใช้ไม้หนีบผ้าเพิ่ม",
      nl: "Het lijkt erop dat het flink gaat waaien. Gebruik extra wasknijpers.",
      zh: "看起来风会比较大，请多用几个衣夹。",
      "zh-tw": "看起來風會比較大，請多用幾個曬衣夾。",
      ru: "Похоже, будет ветрено. Используйте побольше прищепок.",
      uk: "Схоже, буде вітряно. Візьміть більше прищіпок.",
      ko: "바람이 셀 것 같습니다. 빨래집게를 넉넉히 쓰세요.",
      ur: "لگتا ہے تیز ہوا چلے گی۔ براہِ کرم زیادہ چٹکیاں (کلپ) لگائیں۔",
      bn: "মনে হচ্ছে জোরে বাতাস বইবে। বাড়তি ক্লিপ লাগিয়ে দিন।"
   },
   nodry: {
      en: "With these conditions the laundry will not dry (humidity too high).",
      he: "בתנאים האלה הכביסה לא תתייבש (הלחות גבוהה מדי).",
      de: "Unter diesen Bedingungen trocknet die Wäsche nicht (zu hohe Luftfeuchtigkeit).",
      it: "In queste condizioni il bucato non si asciuga (umidità troppo alta).",
      es: "En estas condiciones la ropa no se seca (humedad demasiado alta).",
      pt: "Nessas condições a roupa não seca (umidade alta demais).",
      fr: "Dans ces conditions, le linge ne sèche pas (humidité trop élevée).",
      ja: "この条件では洗濯物は乾きません（湿度が高すぎます）。",
      pl: "W tych warunkach pranie nie wyschnie (zbyt wysoka wilgotność).",
      el: "Με αυτές τις συνθήκες τα ρούχα δεν στεγνώνουν (πολύ υψηλή υγρασία).",
      tr: "Bu koşullarda çamaşır kurumaz (nem çok yüksek).",
      ar: "في هذه الظروف لن يجف الغسيل (الرطوبة مرتفعة جدًا).",
      tl: "Hindi matutuyo ang labada sa ganitong kondisyon (masyadong mataas ang halumigmig).",
      hi: "इन हालात में कपड़े नहीं सूखेंगे (नमी बहुत ज़्यादा है)।",
      id: "Dalam kondisi ini cucian tidak akan kering (kelembapan terlalu tinggi).",
      vi: "Với điều kiện này, đồ sẽ không khô được (độ ẩm quá cao).",
      th: "ในสภาพอากาศแบบนี้ ผ้าจะไม่แห้ง (ความชื้นสูงเกินไป)",
      nl: "Onder deze omstandigheden wordt de was niet droog (luchtvochtigheid te hoog).",
      zh: "在这种条件下衣服晾不干（湿度太高）。",
      "zh-tw": "在這種條件下衣服不會乾（濕度太高）。",
      ru: "В таких условиях бельё не высохнет (слишком высокая влажность).",
      uk: "За таких умов білизна не висохне (надто висока вологість).",
      ko: "이 조건에서는 빨래가 마르지 않습니다(습도가 너무 높음).",
      ur: "ان حالات میں کپڑے نہیں سوکھیں گے (نمی بہت زیادہ ہے)۔",
      bn: "এই অবস্থায় কাপড় শুকাবে না (আর্দ্রতা খুব বেশি)।"
   },
   indoorforecast: {
      en: "Drying indoors: the average temperature and humidity of the 24 hours from hanging, from the forecast, without wind. Change the temperature to check heating, or the wind to check a fan.",
      he: "ייבוש בבית: ממוצע הטמפרטורה והלחות ב-24 השעות מזמן התלייה לפי התחזית, בלי רוח. אפשר לשנות את הטמפרטורה כדי לבדוק חימום, או את הרוח כדי לבדוק מאוורר.",
      de: "Trocknen in der Wohnung: durchschnittliche Temperatur und Luftfeuchtigkeit der 24 Stunden ab dem Aufhängen laut Vorhersage, ohne Wind. Ändern Sie die Temperatur, um die Heizung zu testen, oder den Wind für einen Ventilator.",
      it: "Asciugatura in casa: temperatura e umidità medie delle 24 ore da quando stendi, secondo le previsioni, senza vento. Cambia la temperatura per provare il riscaldamento, o il vento per un ventilatore.",
      es: "Secado en casa: temperatura y humedad medias de las 24 horas desde que tiendes, según el pronóstico, sin viento. Cambia la temperatura para probar la calefacción, o el viento para un ventilador.",
      pt: "Secagem dentro de casa: temperatura e umidade médias das 24 horas a partir de quando você estende, segundo a previsão, sem vento. Mude a temperatura para testar o aquecimento, ou o vento para um ventilador.",
      fr: "Séchage à l’intérieur : température et humidité moyennes des 24 heures à partir de l’étendage, selon les prévisions, sans vent. Modifiez la température pour tester le chauffage, ou le vent pour un ventilateur.",
      ja: "部屋干し：天気予報による、干してから24時間の平均気温と湿度、風なしで計算しています。気温を変えると暖房、風速を変えると扇風機の効果がわかります。",
      pl: "Suszenie w domu: średnia temperatura i wilgotność z 24 godzin od powieszenia według prognozy, bez wiatru. Zmień temperaturę, aby sprawdzić ogrzewanie, albo wiatr, aby sprawdzić wentylator.",
      el: "Στέγνωμα μέσα στο σπίτι: μέση θερμοκρασία και υγρασία των 24 ωρών από το άπλωμα, σύμφωνα με την πρόγνωση, χωρίς αέρα. Αλλάξτε τη θερμοκρασία για να δοκιμάσετε τη θέρμανση, ή τον αέρα για έναν ανεμιστήρα.",
      tr: "Evde kurutma: tahmine göre asıldıktan sonraki 24 saatin ortalama sıcaklık ve nemi, rüzgarsız. Isıtmayı denemek için sıcaklığı, vantilatör için rüzgarı değiştirin.",
      ar: "التجفيف داخل البيت: متوسط درجة الحرارة والرطوبة في الـ24 ساعة من وقت النشر حسب التوقعات، بدون رياح. غيّر درجة الحرارة لتجربة التدفئة، أو الرياح لتجربة مروحة.",
      tl: "Sampay sa loob ng bahay: karaniwang temperatura at halumigmig sa 24 na oras mula sa pagsasampay, ayon sa taya ng panahon, nang walang hangin. Baguhin ang temperatura para subukan ang heater, o ang hangin para sa electric fan.",
      hi: "घर के अंदर सुखाना: पूर्वानुमान के अनुसार कपड़े टाँगने से अगले 24 घंटों का औसत तापमान और नमी, बिना हवा के। हीटर आज़माने के लिए तापमान बदलें, या पंखे के लिए हवा।",
      id: "Menjemur di dalam rumah: suhu dan kelembapan rata-rata 24 jam sejak menjemur, menurut prakiraan cuaca, tanpa angin. Ubah suhu untuk mencoba pemanas, atau angin untuk kipas angin.",
      vi: "Phơi trong nhà: dùng nhiệt độ và độ ẩm trung bình theo dự báo trong 24 giờ kể từ lúc phơi, không tính gió. Thay đổi nhiệt độ để thử bật sưởi, hoặc thay đổi tốc độ gió để thử bật quạt.",
      th: "ตากผ้าในบ้าน: ใช้อุณหภูมิและความชื้นเฉลี่ยตามพยากรณ์อากาศใน 24 ชั่วโมงนับจากเวลาที่ตาก โดยไม่มีลม ลองเปลี่ยนอุณหภูมิเพื่อดูผลของฮีตเตอร์ หรือเปลี่ยนความเร็วลมเพื่อดูผลของพัดลม",
      nl: "Binnen drogen: de gemiddelde temperatuur en luchtvochtigheid van de 24 uur na het ophangen, volgens de weersverwachting, zonder wind. Verander de temperatuur om het effect van de verwarming te zien, of de wind voor een ventilator.",
      zh: "室内晾干：使用天气预报中从晾衣起 24 小时内的平均气温和湿度，不考虑风。调整气温可查看开暖气的效果，调整风速可查看开电风扇的效果。",
      "zh-tw": "在室內晾乾：使用天氣預報中從晾衣起 24 小時內的平均氣溫和濕度，不考慮風。調整氣溫可以看開暖氣的效果，調整風速可以看開電風扇的效果。",
      ru: "Сушка в помещении: средняя температура и влажность за 24 часа с момента развешивания по прогнозу, без ветра. Измените температуру, чтобы проверить отопление, или ветер — чтобы проверить вентилятор.",
      uk: "Сушіння вдома: середня температура й вологість за 24 години від моменту розвішування, за прогнозом, без вітру. Змініть температуру, щоб перевірити опалення, або вітер — щоб перевірити вентилятор.",
      ko: "실내 건조: 일기예보에서 빨래를 넌 시각부터 24시간의 평균 기온과 습도를 바람 없이 사용합니다. 기온을 바꿔 난방 효과를, 풍속을 바꿔 선풍기 효과를 확인해 보세요.",
      ur: "گھر کے اندر سکھانا: کپڑے ڈالنے کے وقت سے اگلے 24 گھنٹوں کا اوسط درجہ حرارت اور نمی، پیشگوئی کے مطابق، بغیر ہوا کے۔ ہیٹر کا اثر دیکھنے کے لیے درجہ حرارت بدلیں، یا پنکھے کا اثر دیکھنے کے لیے ہوا کی رفتار۔",
      bn: "ঘরের ভেতরে শুকানো: মেলে দেওয়ার সময় থেকে পরের 24 ঘণ্টার গড় তাপমাত্রা ও আর্দ্রতা, পূর্বাভাস অনুযায়ী, বাতাস ছাড়া। হিটারের প্রভাব দেখতে তাপমাত্রা বদলান, আর ফ্যানের প্রভাব দেখতে বাতাসের গতি।"
   },
   indoor: {
      en: "Drying indoors: change the temperature to check heating, or the wind to check a fan.",
      he: "ייבוש בבית: אפשר לשנות את הטמפרטורה כדי לבדוק חימום, או את הרוח כדי לבדוק מאוורר.",
      de: "Trocknen in der Wohnung: Ändern Sie die Temperatur, um die Heizung zu testen, oder den Wind für einen Ventilator.",
      it: "Asciugatura in casa: cambia la temperatura per provare il riscaldamento, o il vento per un ventilatore.",
      es: "Secado en casa: cambia la temperatura para probar la calefacción, o el viento para un ventilador.",
      pt: "Secagem dentro de casa: mude a temperatura para testar o aquecimento, ou o vento para um ventilador.",
      fr: "Séchage à l’intérieur : modifiez la température pour tester le chauffage, ou le vent pour un ventilateur.",
      ja: "部屋干し：気温を変えると暖房、風速を変えると扇風機の効果がわかります。",
      pl: "Suszenie w domu: zmień temperaturę, aby sprawdzić ogrzewanie, albo wiatr, aby sprawdzić wentylator.",
      el: "Στέγνωμα μέσα στο σπίτι: αλλάξτε τη θερμοκρασία για να δοκιμάσετε τη θέρμανση, ή τον αέρα για έναν ανεμιστήρα.",
      tr: "Evde kurutma: ısıtmayı denemek için sıcaklığı, vantilatör için rüzgarı değiştirin.",
      ar: "التجفيف داخل البيت: غيّر درجة الحرارة لتجربة التدفئة، أو الرياح لتجربة مروحة.",
      tl: "Sampay sa loob ng bahay: baguhin ang temperatura para subukan ang heater, o ang hangin para sa electric fan.",
      hi: "घर के अंदर सुखाना: हीटर आज़माने के लिए तापमान बदलें, या पंखे के लिए हवा।",
      id: "Menjemur di dalam rumah: ubah suhu untuk mencoba pemanas, atau angin untuk kipas angin.",
      vi: "Phơi trong nhà: thay đổi nhiệt độ để thử bật sưởi, hoặc thay đổi tốc độ gió để thử bật quạt.",
      th: "ตากผ้าในบ้าน: ลองเปลี่ยนอุณหภูมิเพื่อดูผลของฮีตเตอร์ หรือเปลี่ยนความเร็วลมเพื่อดูผลของพัดลม",
      nl: "Binnen drogen: verander de temperatuur om het effect van de verwarming te zien, of de wind voor een ventilator.",
      zh: "室内晾干：调整气温可查看开暖气的效果，调整风速可查看开电风扇的效果。",
      "zh-tw": "在室內晾乾：調整氣溫可以看開暖氣的效果，調整風速可以看開電風扇的效果。",
      ru: "Сушка в помещении: измените температуру, чтобы проверить отопление, или ветер — чтобы проверить вентилятор.",
      uk: "Сушіння вдома: змініть температуру, щоб перевірити опалення, або вітер — щоб перевірити вентилятор.",
      ko: "실내 건조: 기온을 바꿔 난방 효과를, 풍속을 바꿔 선풍기 효과를 확인해 보세요.",
      ur: "گھر کے اندر سکھانا: ہیٹر کا اثر دیکھنے کے لیے درجہ حرارت بدلیں، یا پنکھے کا اثر دیکھنے کے لیے ہوا کی رفتار۔",
      bn: "ঘরের ভেতরে শুকানো: হিটারের প্রভাব দেখতে তাপমাত্রা বদলান, আর ফ্যানের প্রভাব দেখতে বাতাসের গতি।"
   },
   outofrange: {
      en: "The forecast covers only the next 7 days, please choose an earlier hanging time.",
      he: "התחזית מכסה רק את 7 הימים הקרובים, נא לבחור זמן תלייה מוקדם יותר.",
      de: "Die Vorhersage reicht nur 7 Tage, bitte eine frühere Aufhängezeit wählen.",
      it: "Le previsioni coprono solo i prossimi 7 giorni, scegli un orario precedente.",
      es: "El pronóstico solo cubre los próximos 7 días, elige una hora anterior.",
      pt: "A previsão cobre só os próximos 7 dias; escolha um horário anterior.",
      fr: "Les prévisions ne couvrent que les 7 prochains jours ; choisissez une heure plus proche.",
      ja: "天気予報は今後7日間のみです。もっと早い時刻を選んでください。",
      pl: "Prognoza obejmuje tylko najbliższe 7 dni, wybierz wcześniejszą godzinę.",
      el: "Η πρόγνωση καλύπτει μόνο τις επόμενες 7 ημέρες, επιλέξτε νωρίτερη ώρα.",
      tr: "Tahmin yalnızca önümüzdeki 7 günü kapsıyor, daha erken bir saat seçin.",
      ar: "تغطي التوقعات الأيام السبعة القادمة فقط، اختر وقتًا أقرب.",
      tl: "Ang taya ng panahon ay para lang sa susunod na 7 araw, pumili ng mas maagang oras.",
      hi: "पूर्वानुमान सिर्फ़ अगले 7 दिनों का है, पहले का कोई समय चुनें।",
      id: "Prakiraan cuaca hanya untuk 7 hari ke depan, pilih waktu yang lebih awal.",
      vi: "Dự báo chỉ có cho 7 ngày tới, vui lòng chọn giờ phơi sớm hơn.",
      th: "พยากรณ์อากาศมีแค่ 7 วันข้างหน้า กรุณาเลือกเวลาตากที่เร็วกว่านี้",
      nl: "De weersverwachting gaat maar 7 dagen vooruit; kies een eerder tijdstip om op te hangen.",
      zh: "天气预报只涵盖未来 7 天，请选择更早的晾衣时间。",
      "zh-tw": "天氣預報只涵蓋未來 7 天，請選擇更早的曬衣時間。",
      ru: "Прогноз охватывает только ближайшие 7 дней, выберите более раннее время.",
      uk: "Прогноз охоплює лише наступні 7 днів, оберіть, будь ласка, ранніший час.",
      ko: "일기예보는 앞으로 7일까지만 제공됩니다. 더 이른 시간을 골라 주세요.",
      ur: "پیشگوئی صرف اگلے 7 دنوں کی ہے، براہِ کرم کپڑے ڈالنے کا پہلے کا وقت چنیں۔",
      bn: "পূর্বাভাস শুধু পরের 7 দিনের, তাই মেলে দেওয়ার জন্য আরও আগের কোনো সময় বেছে নিন।"
   },
   nodryforecast: {
      en: "The laundry will not dry within the 7 day forecast.",
      he: "הכביסה לא תתייבש במהלך 7 ימי התחזית.",
      de: "Die Wäsche trocknet nicht innerhalb der 7-Tage-Vorhersage.",
      it: "Il bucato non si asciugherà entro i 7 giorni delle previsioni.",
      es: "La ropa no se secará dentro de los 7 días del pronóstico.",
      pt: "A roupa não vai secar dentro dos 7 dias da previsão.",
      fr: "Le linge ne séchera pas dans les 7 jours de prévisions.",
      ja: "7日間の予報期間内に洗濯物は乾きません。",
      pl: "Pranie nie wyschnie w ciągu 7 dni prognozy.",
      el: "Τα ρούχα δεν θα στεγνώσουν μέσα στις 7 ημέρες της πρόγνωσης.",
      tr: "Çamaşır 7 günlük tahmin süresi içinde kurumayacak.",
      ar: "لن يجف الغسيل خلال أيام التوقعات السبعة.",
      tl: "Hindi matutuyo ang labada sa loob ng 7 araw ng taya ng panahon.",
      hi: "पूर्वानुमान के 7 दिनों में कपड़े नहीं सूखेंगे।",
      id: "Cucian tidak akan kering dalam 7 hari prakiraan cuaca.",
      vi: "Đồ sẽ không khô trong vòng 7 ngày dự báo.",
      th: "ผ้าจะไม่แห้งภายในช่วงพยากรณ์ 7 วัน",
      nl: "De was wordt niet droog binnen de 7-daagse weersverwachting.",
      zh: "在 7 天的预报期内衣服都晾不干。",
      "zh-tw": "在 7 天的預報期間內衣服都不會乾。",
      ru: "Бельё не высохнет в пределах 7-дневного прогноза.",
      uk: "Білизна не висохне в межах 7-денного прогнозу.",
      ko: "7일 일기예보 기간 안에는 빨래가 마르지 않습니다.",
      ur: "7 دن کی پیشگوئی کے اندر کپڑے نہیں سوکھیں گے۔",
      bn: "7 দিনের পূর্বাভাসের মধ্যে কাপড় শুকাবে না।"
   },
   noforecast: {
      en: "Forecast data is not loaded yet, please press the forecast button first. Calculated with the values above.",
      he: "התחזית עוד לא נטענה, נא ללחוץ קודם על כפתור התחזית. החישוב בוצע לפי הערכים שהוזנו.",
      de: "Die Vorhersage ist noch nicht geladen, bitte zuerst die Wettervorhersage übernehmen. Berechnet mit den eingegebenen Werten.",
      it: "Le previsioni non sono ancora caricate, premi prima il pulsante delle previsioni. Calcolato con i valori inseriti.",
      es: "El pronóstico aún no se ha cargado, pulsa primero el botón del pronóstico. Calculado con los valores introducidos.",
      pt: "A previsão ainda não foi carregada; use primeiro o botão da previsão. Calculado com os valores informados.",
      fr: "Les prévisions ne sont pas encore chargées ; utilisez d’abord le bouton des prévisions. Calcul fait avec les valeurs saisies.",
      ja: "天気予報がまだ読み込まれていません。先に天気予報のボタンを押してください。入力された値で計算しました。",
      pl: "Prognoza nie jest jeszcze wczytana, najpierw naciśnij przycisk prognozy. Obliczono na podstawie wpisanych wartości.",
      el: "Η πρόγνωση δεν έχει φορτωθεί ακόμα, πατήστε πρώτα το κουμπί της πρόγνωσης. Ο υπολογισμός έγινε με τις τιμές που δώσατε.",
      tr: "Hava tahmini henüz yüklenmedi, önce tahmin düğmesine basın. Girilen değerlerle hesaplandı.",
      ar: "لم يتم تحميل التوقعات بعد، اضغط أولًا على زر التوقعات. تم الحساب بالقيم المدخلة.",
      tl: "Hindi pa nakukuha ang taya ng panahon, pindutin muna ang button ng taya ng panahon. Kinalkula gamit ang mga inilagay na halaga.",
      hi: "पूर्वानुमान अभी लोड नहीं हुआ है, पहले पूर्वानुमान वाला बटन दबाएँ। भरी गई जानकारी से गणना की गई।",
      id: "Prakiraan cuaca belum dimuat, tekan dulu tombol prakiraan cuaca. Dihitung dengan nilai yang diisi.",
      vi: "Chưa tải được dữ liệu dự báo, vui lòng nhấn nút dự báo trước. Kết quả được tính theo các giá trị ở trên.",
      th: "ยังไม่ได้โหลดข้อมูลพยากรณ์อากาศ กรุณากดปุ่มพยากรณ์อากาศก่อน ผลลัพธ์นี้คำนวณจากค่าที่กรอกไว้ด้านบน",
      nl: "De weersverwachting is nog niet geladen; druk eerst op de knop voor de weersverwachting. Berekend met de ingevulde waarden.",
      zh: "天气预报数据尚未加载，请先点击天气预报按钮。当前结果按上方填写的数值计算。",
      "zh-tw": "天氣預報資料尚未載入，請先按天氣預報按鈕。目前結果是依上方填寫的數值計算。",
      ru: "Прогноз ещё не загружен, сначала нажмите кнопку прогноза. Расчёт выполнен по введённым значениям.",
      uk: "Прогноз ще не завантажено, спершу натисніть кнопку прогнозу. Розраховано за значеннями вище.",
      ko: "일기예보를 아직 불러오지 않았습니다. 먼저 일기예보 버튼을 눌러 주세요. 위에 입력한 값으로 계산했습니다.",
      ur: "پیشگوئی کا ڈیٹا ابھی لوڈ نہیں ہوا، براہِ کرم پہلے پیشگوئی کا بٹن دبائیں۔ حساب اوپر دی گئی قدروں سے لگایا گیا ہے۔",
      bn: "পূর্বাভাসের তথ্য এখনো লোড হয়নি, আগে পূর্বাভাস বাটন চাপুন। ওপরের মানগুলো দিয়ে হিসাব করা হয়েছে।"
   },
   sunmanual: {
      en: "Direct sunlight is only taken into account when using the forecast.",
      he: "שמש ישירה נלקחת בחשבון רק בשימוש בתחזית.",
      de: "Direkte Sonne wird nur mit der Vorhersage berücksichtigt.",
      it: "Il sole diretto viene considerato solo con le previsioni.",
      es: "El sol directo solo se tiene en cuenta con el pronóstico.",
      pt: "O sol direto só é considerado com a previsão.",
      fr: "Le soleil direct n’est pris en compte qu’avec les prévisions.",
      ja: "直射日光は天気予報を使うときだけ考慮されます。",
      pl: "Bezpośrednie słońce jest uwzględniane tylko z prognozą.",
      el: "Ο άμεσος ήλιος λαμβάνεται υπόψη μόνο με την πρόγνωση.",
      tr: "Doğrudan güneş yalnızca hava tahminiyle hesaba katılır.",
      ar: "لا تُحسب الشمس المباشرة إلا مع التوقعات.",
      tl: "Ang direktang araw ay kasama lang kapag ginamit ang taya ng panahon.",
      hi: "सीधी धूप सिर्फ़ पूर्वानुमान के साथ गिनी जाती है।",
      id: "Sinar matahari langsung hanya dihitung dengan prakiraan cuaca.",
      vi: "Nắng chiếu trực tiếp chỉ được tính khi dùng dự báo thời tiết.",
      th: "แดดส่องโดยตรงจะนำมาคำนวณเฉพาะเมื่อใช้พยากรณ์อากาศเท่านั้น",
      nl: "Direct zonlicht telt alleen mee als je de weersverwachting gebruikt.",
      zh: "只有使用天气预报时才会考虑阳光直射。",
      "zh-tw": "只有使用天氣預報時才會考慮陽光直射。",
      ru: "Прямое солнце учитывается только при расчёте по прогнозу.",
      uk: "Пряме сонце враховується лише під час розрахунку за прогнозом.",
      ko: "직사광선은 일기예보를 사용할 때만 반영됩니다.",
      ur: "براہِ راست دھوپ کا حساب صرف پیشگوئی استعمال کرتے وقت ہوتا ہے۔",
      bn: "সরাসরি রোদ শুধু পূর্বাভাস ব্যবহার করলেই হিসাবে ধরা হয়।"
   },
   badinput: {
      en: "Please enter temperature, relative humidity (0-100), wind speed and fabric thickness.",
      he: "נא להזין טמפרטורה, לחות יחסית (0-100), מהירות רוח ועובי בד.",
      de: "Bitte Temperatur, relative Luftfeuchtigkeit (0–100), Windgeschwindigkeit und Stoffdicke eingeben.",
      it: "Inserisci temperatura, umidità relativa (0-100), velocità del vento e spessore del tessuto.",
      es: "Introduce la temperatura, la humedad relativa (0-100), la velocidad del viento y el grosor de la tela.",
      pt: "Informe a temperatura, a umidade relativa (0-100), a velocidade do vento e a espessura do tecido.",
      fr: "Saisissez la température, l’humidité relative (0-100), la vitesse du vent et l’épaisseur du tissu.",
      ja: "気温、相対湿度（0〜100）、風速、生地の厚さを入力してください。",
      pl: "Wpisz temperaturę, wilgotność względną (0-100), prędkość wiatru i grubość tkaniny.",
      el: "Συμπληρώστε θερμοκρασία, σχετική υγρασία (0-100), ταχύτητα ανέμου και πάχος υφάσματος.",
      tr: "Sıcaklık, bağıl nem (0-100), rüzgar hızı ve kumaş kalınlığını girin.",
      ar: "أدخل درجة الحرارة والرطوبة النسبية (0-100) وسرعة الرياح وسُمك القماش.",
      tl: "Ilagay ang temperatura, relatibong halumigmig (0-100), bilis ng hangin at kapal ng tela.",
      hi: "तापमान, सापेक्ष नमी (0-100), हवा की गति और कपड़े की मोटाई भरें।",
      id: "Isi suhu, kelembapan relatif (0-100), kecepatan angin, dan ketebalan kain.",
      vi: "Vui lòng nhập nhiệt độ, độ ẩm tương đối (0-100), tốc độ gió và độ dày vải.",
      th: "กรุณากรอกอุณหภูมิ ความชื้นสัมพัทธ์ (0-100) ความเร็วลม และความหนาของผ้า",
      nl: "Vul temperatuur, relatieve luchtvochtigheid (0-100), windsnelheid en dikte van de stof in.",
      zh: "请输入气温、相对湿度（0-100）、风速和布料厚度。",
      "zh-tw": "請輸入氣溫、相對濕度（0-100）、風速和布料厚度。",
      ru: "Введите температуру, относительную влажность (0–100), скорость ветра и толщину ткани.",
      uk: "Введіть температуру, відносну вологість (0–100), швидкість вітру й товщину тканини.",
      ko: "기온, 상대 습도(0-100), 풍속, 옷감 두께를 입력해 주세요.",
      ur: "براہِ کرم درجہ حرارت، نسبتی نمی (0-100)، ہوا کی رفتار اور کپڑے کی موٹائی درج کریں۔",
      bn: "তাপমাত্রা, আপেক্ষিক আর্দ্রতা (0-100), বাতাসের গতি আর কাপড়ের পুরুত্ব লিখুন।"
   },
   locating: {
      en: "Locating…",
      he: "מאתר מיקום…",
      de: "Standort wird ermittelt…",
      it: "Ricerca della posizione…",
      es: "Buscando tu ubicación…",
      pt: "Localizando…",
      fr: "Localisation en cours…",
      ja: "現在地を確認しています…",
      pl: "Ustalanie lokalizacji…",
      el: "Εντοπισμός θέσης…",
      tr: "Konum bulunuyor…",
      ar: "جارٍ تحديد الموقع…",
      tl: "Hinahanap ang lokasyon…",
      hi: "जगह का पता लगाया जा रहा है…",
      id: "Mencari lokasi…",
      vi: "Đang xác định vị trí…",
      th: "กำลังค้นหาตำแหน่ง…",
      nl: "Locatie bepalen…",
      zh: "正在定位…",
      "zh-tw": "正在定位…",
      ru: "Определяем местоположение…",
      uk: "Визначаємо місцезнаходження…",
      ko: "위치 확인 중…",
      ur: "مقام معلوم کیا جا رہا ہے…",
      bn: "অবস্থান খোঁজা হচ্ছে…"
   },
   nolocation: {
      en: "Unable to retrieve your location",
      he: "לא ניתן לקבל את המיקום שלך",
      de: "Ihr Standort konnte nicht ermittelt werden",
      it: "Impossibile ottenere la tua posizione",
      es: "No se pudo obtener tu ubicación",
      pt: "Não foi possível obter a sua localização",
      fr: "Impossible d’obtenir votre position",
      ja: "現在地を取得できませんでした",
      pl: "Nie udało się ustalić Twojej lokalizacji",
      el: "Δεν ήταν δυνατός ο εντοπισμός της θέσης σας",
      tr: "Konumunuz alınamadı",
      ar: "تعذّر تحديد موقعك",
      tl: "Hindi makuha ang iyong lokasyon",
      hi: "आपकी जगह का पता नहीं चल सका",
      id: "Lokasi Anda tidak dapat ditemukan",
      vi: "Không thể xác định vị trí của bạn",
      th: "ไม่สามารถระบุตำแหน่งของคุณได้",
      nl: "Je locatie kan niet worden bepaald",
      zh: "无法获取你的位置",
      "zh-tw": "無法取得您的位置",
      ru: "Не удалось определить ваше местоположение",
      uk: "Не вдалося визначити ваше місцезнаходження",
      ko: "위치를 가져올 수 없습니다",
      ur: "آپ کا مقام معلوم نہیں ہو سکا",
      bn: "আপনার অবস্থান পাওয়া যায়নি"
   },
   nogeo: {
      en: "Geolocation is not supported by your browser",
      he: "הדפדפן לא תומך באיתור מיקום",
      de: "Ihr Browser unterstützt keine Standortbestimmung",
      it: "Il tuo browser non supporta la geolocalizzazione",
      es: "Tu navegador no admite la geolocalización",
      pt: "O seu navegador não suporta geolocalização",
      fr: "Votre navigateur ne prend pas en charge la géolocalisation",
      ja: "お使いのブラウザは位置情報に対応していません",
      pl: "Twoja przeglądarka nie obsługuje geolokalizacji",
      el: "Ο περιηγητής σας δεν υποστηρίζει γεωεντοπισμό",
      tr: "Tarayıcınız konum belirlemeyi desteklemiyor",
      ar: "متصفحك لا يدعم تحديد الموقع",
      tl: "Hindi sinusuportahan ng iyong browser ang geolocation",
      hi: "आपका ब्राउज़र लोकेशन की सुविधा नहीं देता",
      id: "Browser Anda tidak mendukung geolokasi",
      vi: "Trình duyệt của bạn không hỗ trợ định vị",
      th: "เบราว์เซอร์ของคุณไม่รองรับการระบุตำแหน่ง",
      nl: "Je browser ondersteunt geen locatiebepaling",
      zh: "你的浏览器不支持定位功能",
      "zh-tw": "您的瀏覽器不支援定位功能",
      ru: "Ваш браузер не поддерживает геолокацию",
      uk: "Ваш браузер не підтримує геолокацію",
      ko: "이 브라우저는 위치 정보를 지원하지 않습니다",
      ur: "آپ کا براؤزر مقام معلوم کرنے کی سہولت نہیں رکھتا",
      bn: "আপনার ব্রাউজার অবস্থান নির্ণয় সমর্থন করে না"
   },
   noweather: {
      en: "Weather data not available",
      he: "נתוני מזג האוויר אינם זמינים",
      de: "Wetterdaten nicht verfügbar",
      it: "Dati meteo non disponibili",
      es: "Datos del tiempo no disponibles",
      pt: "Dados do tempo indisponíveis",
      fr: "Données météo indisponibles",
      ja: "天気データを取得できません",
      pl: "Dane pogodowe są niedostępne",
      el: "Τα δεδομένα καιρού δεν είναι διαθέσιμα",
      tr: "Hava durumu verileri kullanılamıyor",
      ar: "بيانات الطقس غير متوفرة",
      tl: "Walang makuhang datos ng panahon",
      hi: "मौसम की जानकारी उपलब्ध नहीं है",
      id: "Data cuaca tidak tersedia",
      vi: "Không có dữ liệu thời tiết",
      th: "ไม่มีข้อมูลสภาพอากาศ",
      nl: "Weergegevens niet beschikbaar",
      zh: "无法获取天气数据",
      "zh-tw": "無法取得天氣資料",
      ru: "Данные о погоде недоступны",
      uk: "Дані про погоду недоступні",
      ko: "날씨 정보를 가져올 수 없습니다",
      ur: "موسم کا ڈیٹا دستیاب نہیں",
      bn: "আবহাওয়ার তথ্য পাওয়া যাচ্ছে না"
   }
};

// the language of the page: pageLang is set in index.html (and by scripts/build-lang.js in the other languages)
function currentLang() {
   return (typeof pageLang !== "undefined" && pageLang) || "en";
}

// msg("dryby", "16:30") replaces {0} with "16:30"
function msg(key) {
   var text = messages[key][currentLang()] || messages[key].en;
   for (var i = 1; i < arguments.length; i++) {
      text = text.replace("{" + (i-1) + "}", arguments[i]);
   }
   return text;
}

// Fahrenheit is used in the USA and a few other countries, the rest of the world uses Celsius
function defaultUnits() {
   var fahrenheitCountries = ["US", "PR", "GU", "VI", "AS", "MP", "UM", "BS", "BZ", "KY", "PW", "FM", "MH", "LR"];
   var fahrenheitTimeZones = ["America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles", "America/Phoenix",
                              "America/Anchorage", "America/Boise", "America/Detroit", "America/Juneau", "America/Sitka",
                              "America/Nome", "America/Adak", "America/Yakutat", "America/Metlakatla", "America/Menominee",
                              "America/Puerto_Rico", "America/St_Thomas", "Pacific/Honolulu", "Pacific/Guam", "Pacific/Saipan",
                              "Pacific/Pago_Pago", "America/Nassau", "America/Belize", "America/Cayman", "Pacific/Palau",
                              "Pacific/Majuro", "Pacific/Kwajalein", "Pacific/Chuuk", "Pacific/Pohnpei", "Pacific/Kosrae",
                              "Africa/Monrovia"];
   // the user's own choice from a previous visit
   try {
      var saved = localStorage.getItem("units");
      if (saved === "metric" || saved === "imperial") {return saved;}
   } catch (e) {}
   // the other languages are for countries that use Celsius (Hebrew for Israel, German, Italian, Spanish):
   // Celsius also when the page is opened from abroad, and by Google's crawler, which runs in the USA
   // and shows the page's text in the search results
   if (currentLang() !== "en") {return "metric";}
   // the time zone says where the user is; the browser language doesn't
   // (many browsers in Israel, for example, are in English (US))
   try {
      var tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
      if (tz && !/^(UTC|GMT|Etc\/)/.test(tz)) {
         return (fahrenheitTimeZones.indexOf(tz) >= 0 || /^America\/(Indiana|Kentucky|North_Dakota)\//.test(tz)) ? "imperial" : "metric";
      }
   } catch (e) {}
   // no time zone: by the country in the browser language
   var languages = navigator.languages || [navigator.language];
   for (var i = 0; i < languages.length; i++) {
      var parts = (languages[i] || "").split("-");
      var region = parts[parts.length - 1];
      if (parts.length > 1 && /^[A-Za-z]{2}$/.test(region)) {
         return fahrenheitCountries.indexOf(region.toUpperCase()) >= 0 ? "imperial" : "metric";
      }
   }
   return "metric";
}

// the calculation is in °C and km/h, the inputs are in the units the user chose
function toCelsius(value)   { return units === "imperial" ? (Number(value) - 32) * 5 / 9 : Number(value); }
function fromCelsius(value) { return units === "imperial" ? Number(value) * 9 / 5 + 32 : Number(value); }
function toKmh(value)       { return units === "imperial" ? Number(value) * 1.609344 : Number(value); }
function fromKmh(value)     { return units === "imperial" ? Number(value) / 1.609344 : Number(value); }

function setUnits(newUnits, convert) {
   var temp = document.getElementById("temp");
   var wind = document.getElementById("wind");
   if (convert) {
      // the user chose, remember it for the next visit
      try {localStorage.setItem("units", newUnits);} catch (e) {}
   }
   if (convert && newUnits !== units) {
      var tempC = temp.value === "" ? "" : toCelsius(temp.value);
      var windKmh = wind.value === "" ? "" : toKmh(wind.value);
      units = newUnits;
      if (tempC !== "") {temp.value = fromCelsius(tempC).toFixed(0);}
      if (windKmh !== "") {wind.value = fromKmh(windKmh).toFixed(0);}
   }
   units = newUnits;
   var imperial = units === "imperial";
   var isHe = currentLang() === "he";
   document.getElementById("temp-unit").textContent = isHe ? (imperial ? "פרנהייט" : "צלזיוס") : (imperial ? "°F" : "°C");
   document.getElementById("wind-unit").textContent = isHe ? (imperial ? "MPH" : "קמ\"ש") : (imperial ? "mph" : "km/h");
}

// 3.4 hours -> "3 hours and 25 minutes" (rounded to 5 minutes)
function formatDuration(hours) {
   var totalMinutes = Math.max(5, Math.round(hours * 60 / 5) * 5);
   var h = Math.floor(totalMinutes / 60);
   var m = totalMinutes % 60;
   var parts = [];
   if (currentLang() === "he") {
      if (h === 1) {parts.push("שעה");}
      else if (h === 2) {parts.push("שעתיים");}
      else if (h > 0) {parts.push(h + " שעות");}
      if (m > 0) {parts.push(m + " דקות");}
      return parts.join(" ו-");
   }
   var lang = currentLang();
   // Japanese, Chinese and Korean: "3時間25分", "3小时25分钟", "3시간 25분"
   var cjk = {ja: ["時間", "分", ""], zh: ["小时", "分钟", ""], "zh-tw": ["小時", "分鐘", ""], ko: ["시간", "분", " "]}[lang];
   if (cjk) {
      if (h > 0) {parts.push(h + cjk[0]);}
      if (m > 0) {parts.push(m + cjk[1]);}
      return parts.join(cjk[2]);
   }
   if (lang === "ar") {
      if (h === 1) {parts.push("ساعة واحدة");}
      else if (h === 2) {parts.push("ساعتان");}
      else if (h > 0) {parts.push(h + (h <= 10 ? " ساعات" : " ساعة"));}
      if (m > 0) {parts.push(m + (m <= 10 ? " دقائق" : " دقيقة"));}
      return parts.join(" و");
   }
   // Russian and Ukrainian: 1, 21 час; 2-4, 22-24 часа; 5-20 часов. The minutes are multiples of 5, so always "минут"
   var slavic = {ru: ["час", "часа", "часов", "минут", " и "], uk: ["година", "години", "годин", "хвилин", " і "]}[lang];
   if (slavic) {
      var ones = h % 10, tens = h % 100;
      if (h > 0) {parts.push(h + " " + (ones === 1 && tens !== 11 ? slavic[0] : ones >= 2 && ones <= 4 && (tens < 12 || tens > 14) ? slavic[1] : slavic[2]));}
      if (m > 0) {parts.push(m + " " + slavic[3]);}
      return parts.join(slavic[4]);
   }
   if (lang === "pl") {
      var few = h % 10 >= 2 && h % 10 <= 4 && (h % 100 < 12 || h % 100 > 14);
      if (h > 0) {parts.push(h + " " + (h === 1 ? "godzina" : few ? "godziny" : "godzin"));}
      if (m > 0) {parts.push(m + " minut");}  // the minutes are multiples of 5, so always "minut"
      return parts.join(" i ");
   }
   // [one hour, hours, minutes, "and"]
   var words = {
      en: ["hour", "hours", "minutes", " and "],
      de: ["Stunde", "Stunden", "Minuten", " und "],
      it: ["ora", "ore", "minuti", " e "],
      es: ["hora", "horas", "minutos", " y "],
      pt: ["hora", "horas", "minutos", " e "],
      fr: ["heure", "heures", "minutes", " et "],
      el: ["ώρα", "ώρες", "λεπτά", " και "],
      tr: ["saat", "saat", "dakika", " "],
      tl: ["oras", "oras", "minuto", " at "],
      hi: ["घंटा", "घंटे", "मिनट", " "],
      id: ["jam", "jam", "menit", " "],
      vi: ["giờ", "giờ", "phút", " "],
      th: ["ชั่วโมง", "ชั่วโมง", "นาที", " "],
      nl: ["uur", "uur", "minuten", " en "],
      ur: ["گھنٹہ", "گھنٹے", "منٹ", " اور "],
      bn: ["ঘণ্টা", "ঘণ্টা", "মিনিট", " "]
   }[lang] || ["hour", "hours", "minutes", " and "];
   if (h > 0) {parts.push(h + " " + (h === 1 ? words[0] : words[1]));}
   if (m > 0) {parts.push(m + " " + words[2]);}
   return parts.join(words[3]);
}

function timeLocale() {
   return {he: "he-IL", de: "de-DE", it: "it-IT", es: "es-ES", pt: "pt-BR", fr: "fr-FR", ja: "ja-JP",
                 pl: "pl-PL", el: "el-GR", tr: "tr-TR", ar: "ar-u-nu-latn",
                 tl: "fil-PH", hi: "hi-IN-u-nu-latn", id: "id-ID",
                 vi: "vi-VN", th: "th-TH-u-ca-gregory-nu-latn", nl: "nl-NL", zh: "zh-CN", "zh-tw": "zh-TW", ru: "ru-RU", uk: "uk-UA",
                 ko: "ko-KR", ur: "ur-PK-u-nu-latn", bn: "bn-BD-u-nu-latn"}[currentLang()] || [];
}

// local time, with the day name if it is not today (or always, with withDay)
function formatTime(date, withDay) {
   var options = {hour: "2-digit", minute: "2-digit"};
   if (withDay || date.toDateString() !== new Date().toDateString()) {
      options.weekday = "long";
   }
   return date.toLocaleString(timeLocale(), options);
}

// the time of index i in the forecast arrays (open-meteo starts at 00:00 GMT of the day it was asked)
function forecastTime(i) {
   var d = new Date();
   var base = forecastBase || Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
   return new Date(base + i * 3600 * 1000);
}

async function getJSON() {
   const apiUrl = 'https://api.open-meteo.com/v1/forecast?latitude='+latitude +'&longitude='+longitude+ '&hourly=temperature_2m,relative_humidity_2m,precipitation_probability,precipitation,wind_speed_10m,shortwave_radiation,cloud_cover&forecast_days=7';

   const response = await fetch(apiUrl);
   if (!response.ok) {
      throw new Error('Forecast request failed: ' + response.status);
   }
   return response.json();
}


async function getweather()
{
    const json = await getJSON();

    // open-meteo returns hourly data starting at 00:00 GMT of today
    forecastBase = json.hourly.time ? Date.parse(json.hourly.time[0] + "Z") : null;
    const hour = Math.max(0, Math.floor((Date.now() - forecastTime(0).getTime()) / 3600000));

    weekrh2 = json.hourly.relative_humidity_2m;
    weekt2 = json.hourly.temperature_2m;
    weekprecipitation = json.hourly.precipitation;
    weekprob = json.hourly.precipitation_probability;
    weekwind10 = json.hourly.wind_speed_10m;
    weekradiation = json.hourly.shortwave_radiation;
    weekcloud = json.hourly.cloud_cover;
    forecastStartHour = hour;

    showForecastHour(hour);
    document.querySelector('#useforecast').checked = true;
}

// the forecast of hour i in the fields
function showForecastHour(i) {
    i = Math.min(Math.max(0, i), weekt2.length - 1);
    document.getElementById("temp").value = fromCelsius(weekt2[i]).toFixed(0);
    document.getElementById("humid").value = weekrh2[i].toFixed(0);
    document.getElementById("wind").value = fromKmh(weekwind10[i]/2).toFixed(0); // wind at 1.5 meters height, same as in forecastcalc
}

// the index of the forecast hour of a time (a Date, without it: the current hour)
function forecastIndex(time) {
    if (!time) {return forecastStartHour;}
    return Math.max(0, Math.floor((time.getTime() - forecastTime(0).getTime()) / 3600000));
}

// the average temperature and humidity of the forecast for some hours from start (drying indoors without heating)
function forecastAverage(start, hours) {
    var i = forecastIndex(start);
    var temp = 0, humid = 0, n = 0;
    for (var j = i; j < i + hours && j < weekt2.length; j++) {
        if (weekt2[j] == null || weekrh2[j] == null) {break;}
        temp = temp + weekt2[j];
        humid = humid + weekrh2[j];
        n = n + 1;
    }
    if (n === 0) {return {outOfRange: true};}
    return {temp: temp / n, humid: humid / n};
}

// width is the remaining water in mm, every hour the drying rate (mm/hour) of that hour is removed.
// start is when the laundry is hung (a Date), without it: from the current hour
// item: the thickness in mm, or "jeans" (see waterLoad)
function forecastcalc(item, sun, start){
var totalhours = 0;
var totalrain = 0;
var rainStart = null;
var maxProb = 0;
var maxwind = 0;
var frost = false;
var humidity;
var load = waterLoad(item);
var moisture = SPIN_MOISTURE;
var dry = !(load > 0);
var i = forecastStartHour;
var hourPart = 1; // the part of the first hour that is left after hanging
if (start)
{
   var fromBase = (start.getTime() - forecastTime(0).getTime()) / 3600000;
   i = Math.max(0, Math.floor(fromBase));
   hourPart = fromBase > 0 ? 1 - (fromBase - i) : 1;
   if (i >= weekt2.length || weekt2[i] == null)
      {return {hours: Infinity, outOfRange: true, rain: false, rainStart: null, maxProb: 0, windy: false};}
}
while (!dry)
{
   if (i >= weekt2.length || weekt2[i] == null)
      {totalhours = Infinity; break;}
   // I devide the wind by 2, because it's 1.5 meters height and not 10 meters
   var rate = dryingRate(weekt2[i], weekrh2[i], weekwind10[i]/2, sun && weekradiation ? weekradiation[i] : null);
   totalrain = totalrain + weekprecipitation[i];
   if (weekprecipitation[i] > 0 && rainStart === null)
      {rainStart = forecastTime(i - 1);} // precipitation is the sum of the preceding hour
   if (weekprob && weekprob[i] > maxProb)
      {maxProb = weekprob[i];}
   if (weekwind10[i] > maxwind)
      {maxwind = weekwind10[i];}
   if (weekt2[i] < 0)
      {frost = true;}
   var humidHour = weekrh2[i] > averageHumidity(i, 24) + HUMID_HOUR;
   var step = dryStep(moisture, rate, weekrh2[i], load, hourPart, humidHour);
   humidity = weekrh2[i];
   dry = step.hours <= hourPart;
   totalhours = totalhours + (dry ? step.hours : hourPart);
   moisture = step.moisture;
   hourPart = 1;
   i = i + 1;
} // end of while !dry

var from = start || new Date();
if (rainStart !== null && rainStart < from)
   {rainStart = from;}
return {hours: totalhours, rain: totalrain > 0.1, rainStart: rainStart, maxProb: maxProb, windy: maxwind > 12, frost: frost, damp: feelsDamp(humidity)};
}

// After the laundry is dry, rain makes it wet again. If it rains within RAIN_WATCH_HOURS after the laundry is dry,
// returns until when to take it down, and, if it stays out, when it is dry again: from the first hour without rain
// it dries again like freshly hung laundry. (Humidity
// is already in the drying time, see dryStep.)
var RAIN_WATCH_HOURS = 24;
function afterDry(item, sun, dryTime) {
   var none = {takeDownBy: null, dryAgain: null};
   if (!weekt2 || !weekprecipitation) {return none;}
   var fromBase = (dryTime.getTime() - forecastTime(0).getTime()) / 3600000;
   var first = Math.max(0, Math.floor(fromBase));
   var takeDownBy = null;
   // precipitation is the sum of the preceding hour; rain before the laundry was dry is the rain warning
   for (var j = first + 1; j < weekt2.length && weekt2[j] != null && j - 1 < fromBase + RAIN_WATCH_HOURS; j++) {
      if (weekprecipitation[j] > 0.1) {takeDownBy = forecastTime(j - 1); break;}
   }
   if (takeDownBy === null) {return none;}
   if (takeDownBy < dryTime) {takeDownBy = dryTime;}
   for (var k = j + 1; k < weekt2.length && weekt2[k] != null; k++) {
      if (!(weekprecipitation[k] > 0.1)) {
         var again = forecastcalc(item, sun, forecastTime(k - 1)); // the rain ended at the start of hour k - 1
         if (again.hours === Infinity) {break;}
         return {takeDownBy: takeDownBy, dryAgain: new Date(forecastTime(k - 1).getTime() + again.hours * 3600 * 1000)};
      }
   }
   return {takeDownBy: takeDownBy, dryAgain: null};
}

// saturation vapor pressure in Pa, above water, and above ice below zero (Buck 1981)
function vaporPressure(temp, ice){
 return ice ? 611.15 * Math.exp((23.036 - temp/333.7) * temp / (279.82 + temp))
            : 611.21 * Math.exp((18.678 - temp/234.5) * temp / (257.14 + temp));
}

// kg of vapor in 1 kg of air
function humidityRatio(pressure){
 return 0.622 * pressure / (101325 - pressure);
}

// Evaporation from each side of a wet cloth, in kg/(m*m*hour), wind in km/h at the clothesline.
// The evaporation cools the cloth below the air temperature, until the heat it gets from the air, the surroundings and
// the sun is the heat the evaporation takes (the balance behind the Penman equation).
// radiation in W/(m*m) is given for an outer clothesline in the sun, with the whole wind; without it, it is the middle one.
function dryingRate(temp, humid, wind, radiation){
 temp = Number(temp);
 var outer = radiation !== undefined && radiation !== null;
 var speed = Math.max(Number(wind) || 0, 0) / 3.6 * (outer ? 1 : MIDDLE_WIND); // m/s
 var sunHeat = outer ? SUN_FACTOR * Math.max(Number(radiation) || 0, 0) : 0;

 // heat from the air, W/(m*m*K): 4 in still air, and flow along a plate in the wind
 var plate = TURBULENCE * 0.664 * Math.sqrt(speed * CLOTH_LENGTH / 1.55e-5) * 0.89 * 0.026 / CLOTH_LENGTH;
 var convection = Math.cbrt(Math.pow(4, 3) + Math.pow(plate, 3));
 if (!outer) {
    // the air between two rows of clothes gets humid and cold on its way
    var ntu = 2 * convection / AIR_HEAT * LINE_LENGTH / (AIR_DENSITY * Math.max(speed, STILL_AIR) * LINE_GAP);
    convection = convection * (1 - Math.exp(-ntu)) / ntu;
 }
 var surroundings = (outer ? 1 : MIDDLE_RADIATION) * 4 * 0.95 * 5.67e-8 * Math.pow(temp + 273.15, 3);

 // the humidity of the forecast is relative to water, also below zero
 var air = humidityRatio(Number(humid) / 100 * vaporPressure(temp, false));
 function evaporation(cloth) { // kg/(m*m*s)
    return convection / AIR_HEAT * (humidityRatio(vaporPressure(cloth, cloth < 0)) - air);
 }
 // find the temperature of the cloth; below zero it is frozen, and the ice turns straight into vapor (sublimation)
 var low = temp - 40, high = temp + 60;
 for (var n = 0; n < 50; n++) {
    var cloth = (low + high) / 2;
    var gets = (convection + surroundings) * (temp - cloth) + sunHeat;
    if (gets > (cloth < 0 ? SUBLIMATION_HEAT : LATENT_HEAT) * evaporation(cloth)) {low = cloth;}
    else {high = cloth;}
 }
 var rate = evaporation(low) * 3600;
 return rate > 1e-6 ? rate : 0;
}

// kg of water after the spin for 1 m*m of each side, where the item dries last. item is the thickness in mm, or "jeans".
// A T-shirt (1 mm) has 0.1 and jeans 0.3, times SEAMS for the seams and the waistband; a towel (2 mm) has 0.3, no seams.
var SEAMS = 1.5; // an estimate: thicker, but part of the water moves to the thin fabric next to the seam
function waterLoad(item){
 return item === "jeans" ? 0.3 * SEAMS : 0.15 * Number(item);
}

// kg of water that 1 kg of dry cotton keeps in air of this humidity
function airMoisture(humid){
 var table = [[0, 0], [30, 0.04], [40, 0.05], [50, 0.06], [60, 0.07], [70, 0.085], [80, 0.105], [90, 0.15], [100, 0.25]];
 humid = Math.min(Math.max(Number(humid), 0), 100);
 for (var n = 1; humid > table[n][0]; n++) {}
 var a = table[n - 1], b = table[n];
 return a[1] + (b[1] - a[1]) * (humid - a[0]) / (b[0] - a[0]);
}

// the average humidity of the hours of the forecast from index i
function averageHumidity(i, hours){
 var sum = 0, n = 0;
 for (var j = i; j < i + hours && j < weekrh2.length && weekrh2[j] != null; j++) {sum = sum + weekrh2[j]; n = n + 1;}
 return n > 0 ? sum / n : 100;
}

// true if laundry that is as dry as this air allows still feels a little damp
function feelsDamp(humid){
 return airMoisture(humid) + DRY_MARGIN > DAMP_MOISTURE;
}

// Dries the cloth in constant weather. Returns the hours until it is dry (Infinity if never), and its moisture
// (kg of water in 1 kg of dry cloth) after the given hours. The rate is constant down to CRITICAL_MOISTURE, and from
// there it slows down towards the moisture of the air; in humid air an almost dry cloth takes some water back.
// Dry is close to the moisture the cloth keeps in this air, also where the air is always humid. But not in a humid hour
// of the day (humidHour): laundry does not become dry just because the night gets humid.
function dryStep(moisture, rate, humid, load, hours, humidHour){
 var end = airMoisture(humid);
 var target = end + DRY_MARGIN;
 if (moisture <= target && !humidHour) {return {hours: 0, moisture: moisture};}
 var perHour = rate * SPIN_MOISTURE / load;
 if (!(perHour > 0)) {return {hours: Infinity, moisture: moisture};}
 var constant = Math.max(moisture - CRITICAL_MOISTURE, 0) / perHour;
 var from = Math.min(moisture, CRITICAL_MOISTURE);
 var slowdown = perHour / (CRITICAL_MOISTURE - end);
 var total = humidHour ? Infinity : constant + Math.log((from - end) / (target - end)) / slowdown;
 return {
    hours: total,
    moisture: hours < constant ? moisture - perHour * hours : end + (from - end) * Math.exp(-slowdown * (hours - constant))
 };
}

// hours (not rounded) to dry on the middle clothesline, Infinity if it will not dry
function calc(temp,humid,wind,item){
 return dryStep(SPIN_MOISTURE, dryingRate(temp, humid, wind), humid, waterLoad(item), 0).hours;
}
