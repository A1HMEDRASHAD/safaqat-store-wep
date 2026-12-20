/* ============================================================================
 * js/i18n.js — لغة المتجر: العربية / English / Türkçe
 * كل ما هو في تحكّمنا يتبدّل مع اللغة (نصوص الواجهة، placeholder، title،
 * aria-label، alt، الاتجاه dir، التواريخ والأرقام عبر Intl)، عدا المحتوى
 * الخارجي (عناوين الكتب وأسماء المؤلفين ونبذهم واقتباساتهم وتعليقات القراء)
 * فيبقى كما هو. الترجمة بقاموس عبارات: الأطول أولاً، والنص العربي الأصلي
 * محفوظ لكل عقدة حتى يعود عند الرجوع للعربية ويُترجم منه للإنجليزية/التركية.
 * التفضيل محفوظ في localStorage بمفتاح saad-lang.
 * ========================================================================== */

export const LANGS = ["ar", "en", "tr"];
export const LANG_STORAGE_KEY = "saad-lang";
const LOCALES = { ar: "ar-EG", en: "en-US", tr: "tr-TR" };

/* القاموس: عربي -> [English, Türkçe]. مفاتيحه عبارات واجهة المتجر المستخرجة
 * من index.html ووحدات js (الأكثر تكراراً والأهم)، مرتبة موضوعياً للصيانة؛
 * محرك الاستبدال يفرزها بالأطول تلقائياً فلا يهم ترتيبها هنا. */
export const DICT = {
  /* ---- الهوية والتنقل العام ---- */
  "دار صفقات كتابية للنشر والتوزيع": ["Safaqat Kitabiya Publishing & Distribution", "Safaqat Kitabiya Yayıncılık ve Dağıtım"],
  "صفقات كتابية": ["Safaqat Kitabiya", "Safaqat Kitabiya"],
  "شعار دار صفقات كتابية للنشر والتوزيع": ["Safaqat Kitabiya Publishing & Distribution logo", "Safaqat Kitabiya Yayıncılık ve Dağıtım logosu"],
  "المتجر الرسمي لدار صفقات كتابية للنشر والتوزيع — أحدث الروايات والكتب الورقية لحد باب بيتك، واشتراكات القراءة الرقمية لتطبيق SAAD.": ["The official Safaqat Kitabiya store — the latest novels and print books delivered to your door, plus SAAD digital reading subscriptions.", "Safaqat Kitabiya'nın resmî mağazası — en yeni romanlar ve basılı kitaplar kapınıza kadar, ayrıca SAAD dijital okuma abonelikleri."],
  "كتابك الورقي لحد باب بيتك، والرقمي في تطبيق SAAD.": ["Your print book delivered to your door, and the digital edition in the SAAD app.", "Basılı kitabınız kapınıza kadar, dijital baskısı SAAD uygulamasında."],
  "كتابك الورقي لحد باب بيتك، والرقمي في تطبيق SAAD": ["Your print book delivered to your door, and the digital edition in the SAAD app", "Basılı kitabınız kapınıza kadar, dijital baskısı SAAD uygulamasında"],
  "— متجر الإصدارات الورقية وبوابة القراءة الرقمية.": ["— the print editions store and your gateway to digital reading.", "— basılı baskılar mağazası ve dijital okumaya açılan kapınız."],
  "الرئيسية": ["Home", "Ana sayfa"],
  "المكتبة": ["Library", "Kütüphane"],
  "الكتب": ["Books", "Kitaplar"],
  "كل الكتب": ["All books", "Tüm kitaplar"],
  "المؤلفون": ["Authors", "Yazarlar"],
  "كل المؤلفين": ["All authors", "Tüm yazarlar"],
  "المؤلفون والكتّاب": ["Authors & writers", "Yazarlar"],
  "كتّاب الدار": ["Our writers", "Yazarlarımız"],
  "العروض": ["Offers", "Kampanyalar"],
  "العروض والباكجات": ["Offers & bundles", "Kampanyalar ve paketler"],
  "كل العروض": ["All offers", "Tüm kampanyalar"],
  "الباقات": ["Plans", "Paketler"],
  "باقات الاشتراك": ["Subscription plans", "Abonelik paketleri"],
  "الاشتراكات": ["Subscriptions", "Abonelikler"],
  "الفعاليات": ["Events", "Etkinlikler"],
  "المعارض والفعاليات": ["Fairs & events", "Fuarlar ve etkinlikler"],
  "الفعاليات والتعاقدات": ["Events & contracts", "Etkinlikler ve sözleşmeler"],
  "نقاط التوزيع": ["Distribution points", "Dağıtım noktaları"],
  "نقاط التوزيع والمكتبات": ["Distribution points & bookstores", "Dağıtım noktaları ve kitapçılar"],
  "مكتبات ومنافذ بيع": ["Bookstores & outlets", "Kitapçılar ve satış noktaları"],
  "التعاقدات": ["Contracts", "Sözleşmeler"],
  "تعاقدات الدار": ["Publishing contracts", "Yayın sözleşmeleri"],
  "كل التعاقدات": ["All contracts", "Tüm sözleşmeler"],
  "إعلان تعاقد": ["Contract announcement", "Sözleşme duyurusu"],
  "السلة": ["Cart", "Sepet"],
  "سلة المشتريات": ["Shopping cart", "Alışveriş sepeti"],
  "حسابك": ["Your account", "Hesabınız"],
  "حسابي": ["My account", "Hesabım"],
  "حسابك والإعدادات": ["Your account & settings", "Hesabınız ve ayarlar"],
  "الإعدادات": ["Settings", "Ayarlar"],
  "طلباتي": ["My orders", "Siparişlerim"],
  "طلباتك": ["Your orders", "Siparişleriniz"],
  "المفضلة": ["Favorites", "Favoriler"],
  "عن الدار": ["About us", "Hakkımızda"],
  "عن الدار والمنصة": ["About the house & platform", "Yayınevi ve platform hakkında"],
  "الخصوصية": ["Privacy", "Gizlilik"],
  "سياسة الخصوصية": ["Privacy policy", "Gizlilik politikası"],
  "الشروط": ["Terms", "Şartlar"],
  "شروط الاستخدام": ["Terms of use", "Kullanım şartları"],
  "الشحن": ["Shipping", "Kargo"],
  "سياسة الشحن": ["Shipping policy", "Kargo politikası"],
  "الإرجاع والاستبدال": ["Returns & exchanges", "İade ve değişim"],
  "سياسة الإرجاع والاستبدال": ["Returns & exchanges policy", "İade ve değişim politikası"],
  "حذف الحساب": ["Delete account", "Hesabı sil"],
  "دخول الموظفين": ["Staff sign-in", "Personel girişi"],
  "التنقل والأدوات": ["Navigation & tools", "Gezinme ve araçlar"],
  "وجهتك": ["Your destination", "Hedefiniz"],
  "جميع الحقوق محفوظة لـ": ["All rights reserved to", "Tüm hakları saklıdır:"],
  "تطوير وبرمجة": ["Developed by", "Geliştirme"],
  "تطوير": ["Development", "Geliştirme"],
  "صفحة رسمية": ["Official page", "Resmî sayfa"],
  "واتساب": ["WhatsApp", "WhatsApp"],
  "واتساب الدعم": ["Support WhatsApp", "Destek WhatsApp"],
  "فيسبوك": ["Facebook", "Facebook"],
  "إنستغرام": ["Instagram", "Instagram"],
  "تيك توك": ["TikTok", "TikTok"],
  "يوتيوب": ["YouTube", "YouTube"],
  "تيليجرام": ["Telegram", "Telegram"],
  "سناب شات": ["Snapchat", "Snapchat"],
  "إكس (X)": ["X", "X"],
  "اللغة": ["Language", "Dil"],
  "اختر اللغة": ["Choose language", "Dil seçin"],
  /* ---- أفعال وحالات عامة ---- */
  "تم": ["Done", "Tamam"],
  "تراجع": ["Back", "Geri"],
  "رجوع": ["Back", "Geri"],
  "إغلاق": ["Close", "Kapat"],
  "إلغاء": ["Cancel", "İptal"],
  "تأكيد": ["Confirm", "Onayla"],
  "تأكيد الإجراء": ["Confirm action", "İşlemi onayla"],
  "هل أنت متأكد من المتابعة؟": ["Are you sure you want to continue?", "Devam etmek istediğinizden emin misiniz?"],
  "حذف": ["Delete", "Sil"],
  "نعم، احذف": ["Yes, delete", "Evet, sil"],
  "إزالة": ["Remove", "Kaldır"],
  "نعم، إزالة": ["Yes, remove", "Evet, kaldır"],
  "تعديل": ["Edit", "Düzenle"],
  "حفظ": ["Save", "Kaydet"],
  "تم الحفظ": ["Saved", "Kaydedildi"],
  "جاري الحفظ": ["Saving", "Kaydediliyor"],
  "جارٍ الحفظ...": ["Saving...", "Kaydediliyor..."],
  "حفظ التعديل": ["Save changes", "Değişikliği kaydet"],
  "مشاركة": ["Share", "Paylaş"],
  "مشاركة / نسخ الرابط": ["Share / copy link", "Paylaş / bağlantıyı kopyala"],
  "نسخ": ["Copy", "Kopyala"],
  "تم النسخ": ["Copied", "Kopyalandı"],
  "جارٍ النسخ...": ["Copying...", "Kopyalanıyor..."],
  "نسخ الرسالة": ["Copy message", "Mesajı kopyala"],
  "عرض الكل": ["View all", "Tümünü gör"],
  "عرض المزيد": ["Show more", "Daha fazla göster"],
  "عرض جميع الكتب": ["View all books", "Tüm kitapları gör"],
  "استعرض التفاصيل": ["View details", "Ayrıntıları gör"],
  "افتح التفاصيل": ["Open details", "Ayrıntıları aç"],
  "التفاصيل *": ["Details *", "Ayrıntılar *"],
  "الكل": ["All", "Tümü"],
  "جديد": ["New", "Yeni"],
  "مجاني": ["Free", "Ücretsiz"],
  "مجاني فقط": ["Free only", "Yalnızca ücretsiz"],
  "100% مجاني": ["100% free", "%100 ücretsiz"],
  "% مجاناً": ["% free", "% ücretsiz"],
  "مختار": ["Selected", "Seçili"],
  "الافتراضي": ["Default", "Varsayılan"],
  "تلقائي": ["Automatic", "Otomatik"],
  "مفعّلة": ["Enabled", "Etkin"],
  "مفعّل:": ["Enabled:", "Etkin:"],
  "نشط": ["Active", "Aktif"],
  "مثبّت": ["Pinned", "Sabitlendi"],
  "مغلقة": ["Closed", "Kapalı"],
  "مفتوح": ["Open", "Açık"],
  "نعم": ["Yes", "Evet"],
  "لا": ["No", "Hayır"],
  "لا أوافق": ["I don't agree", "Kabul etmiyorum"],
  "موافق، نفّذ": ["OK, do it", "Tamam, yap"],
  "نعم، نفّذ": ["Yes, do it", "Evet, yap"],
  "نعم، تأكيد": ["Yes, confirm", "Evet, onayla"],
  "إعادة ضبط": ["Reset", "Sıfırla"],
  "مسح الكل": ["Clear all", "Tümünü temizle"],
  "مسح النص": ["Clear text", "Metni temizle"],
  "جاري التحميل...": ["Loading...", "Yükleniyor..."],
  "جارٍ التحميل...": ["Loading...", "Yükleniyor..."],
  "جاري تحميل المحتوى...": ["Loading content...", "İçerik yükleniyor..."],
  "جاري تحديث محتوى هذه الصفحة من إدارة الدار.": ["Updating this page's content from the house management.", "Bu sayfanın içeriği yönetimden güncelleniyor."],
  "جاري التحقق...": ["Verifying...", "Doğrulanıyor..."],
  "جاري الإرسال...": ["Sending...", "Gönderiliyor..."],
  "تم الإرسال": ["Sent", "Gönderildi"],
  "جاري النشر...": ["Publishing...", "Yayınlanıyor..."],
  "تم النشر": ["Published", "Yayınlandı"],
  "جاري الحذف...": ["Deleting...", "Siliniyor..."],
  "جارٍ الحذف...": ["Deleting...", "Siliniyor..."],
  "تم الحذف": ["Deleted", "Silindi"],
  "جارٍ الفتح...": ["Opening...", "Açılıyor..."],
  "جاري التحديث...": ["Updating...", "Güncelleniyor..."],
  "تم التحديث": ["Updated", "Güncellendi"],
  "تحديث": ["Update", "Güncelle"],
  "تحديثات": ["Updates", "Güncellemeler"],
  "تحديث لحظي": ["Live update", "Anlık güncelleme"],
  "تعذر تحميل بيانات هذا القسم حالياً.": ["Couldn't load this section right now.", "Bu bölüm şu anda yüklenemedi."],
  "حصل خطأ": ["Something went wrong", "Bir hata oluştu"],
  "حاول مجدداً": ["Try again", "Tekrar deneyin"],
  "يوم": ["day", "gün"],
  "يوماً": ["days", "gün"],
  "أجهزة": ["devices", "cihaz"],
  "جهاز": ["device", "cihaz"],
  "منتج": ["item", "ürün"],
  "المنتج": ["Product", "Ürün"],
  "الكمية": ["Quantity", "Adet"],
  "إنقاص الكمية": ["Decrease quantity", "Adedi azalt"],
  "زيادة الكمية": ["Increase quantity", "Adedi artır"],
  "سعر الوحدة": ["Unit price", "Birim fiyat"],
  "المبلغ": ["Amount", "Tutar"],
  "المبلغ النهائي": ["Final amount", "Son tutar"],
  "المبلغ النهائي:": ["Final amount:", "Son tutar:"],
  "الإجمالي": ["Total", "Toplam"],
  "الإجمالي النهائي": ["Grand total", "Genel toplam"],
  "الإجمالي النهائي:": ["Grand total:", "Genel toplam:"],
  "المجموع الفرعي": ["Subtotal", "Ara toplam"],
  "المجموع الفرعي:": ["Subtotal:", "Ara toplam:"],
  "الخصم (": ["Discount (", "İndirim ("],
  "خصم": ["Discount", "İndirim"],
  "خصم (": ["Discount (", "İndirim ("],
  "(خصم": ["(discount", "(indirim"],
  "قيمة التوفير": ["You save", "Kazancınız"],
  "قيمة التوفير:": ["You save:", "Kazancınız:"],
  "قيمة التوفير (": ["You save (", "Kazancınız ("],
  "التوفير (": ["Savings (", "Kazanç ("],
  "تم تطبيق خصم": ["Discount applied", "İndirim uygulandı"],
  "خصم تلقائي": ["Automatic discount", "Otomatik indirim"],
  "تم التطبيق": ["Applied", "Uygulandı"],
  "ج.م": ["EGP", "EGP"],
  /* ---- المظهر والتثبيت ---- */
  "تبديل المظهر": ["Toggle theme", "Temayı değiştir"],
  "تبديل المظهر الفاتح والداكن": ["Toggle light/dark theme", "Açık/koyu temayı değiştir"],
  "المظهر": ["Appearance", "Görünüm"],
  "المظهر والألوان": ["Appearance & colors", "Görünüm ve renkler"],
  "اختيار مظهر المتجر": ["Choose store appearance", "Mağaza görünümünü seçin"],
  "اختر مظهرك المريح: الورقي الفاتح الدافئ (الافتراضي للمتجر) أو الداكن الدافئ المريح للعين ليلاً.": ["Choose your comfortable look: warm light paper (the store default) or warm dark, easy on the eyes at night.", "Rahat görünümünüzü seçin: sıcak açık kâğıt (mağaza varsayılanı) veya gece gözü yormayan sıcak koyu."],
  "فاتح ورقي": ["Light paper", "Açık kâğıt"],
  "داكن دافئ": ["Warm dark", "Sıcak koyu"],
  "وضع فاتح ورقي": ["Light paper mode", "Açık kâğıt modu"],
  "وضع داكن دافئ": ["Warm dark mode", "Sıcak koyu modu"],
  "التبديل إلى الوضع الفاتح الورقي": ["Switch to light paper mode", "Açık kâğıt moduna geç"],
  "التبديل إلى الوضع الداكن الدافئ": ["Switch to warm dark mode", "Sıcak koyu moduna geç"],
  "تم تفعيل الوضع الداكن الدافئ.": ["Warm dark mode enabled.", "Sıcak koyu modu etkinleştirildi."],
  "تم تفعيل الوضع الفاتح الورقي.": ["Light paper mode enabled.", "Açık kâğıt modu etkinleştirildi."],
  "ثبّت التطبيق": ["Install the app", "Uygulamayı yükle"],
  "ثبّت متجر": ["Install the", "Şu mağazayı yükleyin:"],
  "كتطبيق على شاشتك الرئيسية لتصفح أسرع ووصول فوري.": ["as an app on your home screen for faster browsing and instant access.", "ana ekranınıza uygulama olarak ekleyin; daha hızlı gezinme ve anında erişim için."],
  "كتطبيق سريع على شاشتك الرئيسية:": ["as a quick app on your home screen:", "ana ekranınıza hızlı bir uygulama olarak:"],
  "إلى شاشتك الرئيسية كتطبيق سريع في ثوانٍ.": ["to your home screen as a quick app in seconds.", "saniyeler içinde ana ekranınıza hızlı uygulama olarak ekleyin."],
  "أضف متجر": ["Add the", "Şu mağazayı ekleyin:"],
  "تثبيت المتجر على شاشة iPhone": ["Install the store on your iPhone", "Mağazayı iPhone'unuza yükleyin"],
  "لتثبيت متجر": ["To install the", "Şu mağazayı yüklemek için:"],
  "الخطوة الأولى": ["Step one", "Birinci adım"],
  "اضغط على أيقونة المشاركة في أسفل متصفح Safari": ["Tap the share icon at the bottom of Safari", "Safari'nin altındaki paylaş simgesine dokunun"],
  "الخطوة الثانية": ["Step two", "İkinci adım"],
  "اختر «إضافة إلى الشاشة الرئيسية» ثم اضغط «إضافة»": ["Choose “Add to Home Screen”, then tap “Add”", "“Ana Ekrana Ekle”yi seçin, sonra “Ekle”ye dokunun"],
  "تم تثبيت متجر صفقات كتابية كتطبيق على جهازك بنجاح.": ["The Safaqat Kitabiya store was installed as an app on your device.", "Safaqat Kitabiya mağazası cihazınıza uygulama olarak yüklendi."],
  "جاري تثبيت المتجر على شاشتك الرئيسية.": ["Installing the store on your home screen.", "Mağaza ana ekranınıza yükleniyor."],
  "شوي وراجعين لك!": ["Back in a moment!", "Birazdan dönüyoruz!"],
  "بنحدّث الموقع حالياً عشان نرجع لك بتجربة أحلى وأسرع.": ["We're updating the site to come back with a nicer, faster experience.", "Daha güzel ve hızlı bir deneyimle dönmek için siteyi güncelliyoruz."],
  "بنحدّث الموقع حالياً، شوي وراجعين!": ["We're updating the site, back soon!", "Siteyi güncelliyoruz, birazdan dönüyoruz!"],
  /* ---- البحث والتصفح ---- */
  "بحث ذكي": ["Smart search", "Akıllı arama"],
  "صفحة البحث": ["Search page", "Arama sayfası"],
  "دوّر على كتاب، رواية، مؤلف، هاشتاج، أو مكتبة...": ["Search for a book, novel, author, hashtag, or bookstore...", "Kitap, roman, yazar, etiket veya kitapçı arayın..."],
  "ابحث في الكتب والمؤلفين والوسوم والعروض والباقات ونقاط التوزيع": ["Search books, authors, tags, offers, plans and distribution points", "Kitaplarda, yazarlarda, etiketlerde, kampanyalarda, paketlerde ve dağıtım noktalarında arayın"],
  "ابحث في الكتب والمؤلفين والوسوم والعروض والباقات ونقاط التوزيع.": ["Search books, authors, tags, offers, plans and distribution points.", "Kitaplarda, yazarlarda, etiketlerde, kampanyalarda, paketlerde ve dağıtım noktalarında arayın."],
  "اكتب حرفين للبحث الفوري في الكتب والمؤلفين والوسوم والعروض والباقات ونقاط التوزيع.": ["Type two letters to instantly search books, authors, tags, offers, plans and distribution points.", "Kitaplar, yazarlar, etiketler, kampanyalar, paketler ve dağıtım noktalarında anında aramak için iki harf yazın."],
  "اكتشف متجر صفقات كتابية": ["Discover the Safaqat Kitabiya store", "Safaqat Kitabiya mağazasını keşfedin"],
  "أدوات البحث": ["Search tools", "Arama araçları"],
  "تصفية النتائج حسب النوع": ["Filter results by type", "Sonuçları türe göre filtrele"],
  "الهاشتاجات": ["Hashtags", "Etiketler"],
  "هاشتاق": ["Hashtag", "Etiket"],
  "هاشتاج — اضغط لعرض كل الكتب تحته": ["Hashtag — tap to show all books under it", "Etiket — altındaki tüm kitapları görmek için dokunun"],
  "الوسوم": ["Tags", "Etiketler"],
  "وسوم رائجة": ["Trending tags", "Popüler etiketler"],
  "عمليات بحث أخيرة": ["Recent searches", "Son aramalar"],
  "اقتراحات البحث": ["Search suggestions", "Arama önerileri"],
  "تصفح سريع": ["Quick browse", "Hızlı göz at"],
  "تصفّح سريع": ["Quick browse", "Hızlı göz at"],
  "الترتيب": ["Sort", "Sırala"],
  "ترتيب النتائج": ["Sort results", "Sonuçları sırala"],
  "تصفية وترتيب": ["Filter & sort", "Filtrele ve sırala"],
  "الأكثر صلة": ["Most relevant", "En ilgili"],
  "أبجدياً (أ-ي)": ["Alphabetically (A–Z)", "Alfabetik (A–Z)"],
  "أبجدياً (ي-أ)": ["Alphabetically (Z–A)", "Alfabetik (Z–A)"],
  "الأقل سعراً": ["Lowest price", "En düşük fiyat"],
  "الأعلى سعراً": ["Highest price", "En yüksek fiyat"],
  "الأعلى تقييماً": ["Highest rated", "En yüksek puanlı"],
  "الأحدث": ["Newest", "En yeni"],
  "إعادة ضبط الفلاتر": ["Reset filters", "Filtreleri sıfırla"],
  "تمت إعادة ضبط فلاتر البحث.": ["Search filters were reset.", "Arama filtreleri sıfırlandı."],
  "نسخ رابط البحث": ["Copy search link", "Arama bağlantısını kopyala"],
  "نُسخ رابط البحث.": ["Search link copied.", "Arama bağlantısı kopyalandı."],
  "مسح نص البحث": ["Clear search text", "Arama metnini temizle"],
  "مسح سجل البحث": ["Clear search history", "Arama geçmişini temizle"],
  "تم مسح سجل البحث.": ["Search history cleared.", "Arama geçmişi temizlendi."],
  "تم حذف العنصر من سجل البحث.": ["Item removed from search history.", "Öğe arama geçmişinden silindi."],
  "هل أنت متأكد من مسح كل عمليات البحث الأخيرة؟": ["Are you sure you want to clear all recent searches?", "Tüm son aramaları temizlemek istediğinizden emin misiniz?"],
  "نعم، امسح الكل": ["Yes, clear all", "Evet, tümünü temizle"],
  "تخصيص نتائج الكتب": ["Customize book results", "Kitap sonuçlarını özelleştir"],
  "النسخة": ["Edition", "Baskı"],
  "نوع نسخة الكتاب": ["Book edition type", "Kitap baskı türü"],
  "كل النسخ": ["All editions", "Tüm baskılar"],
  "ورقي": ["Print", "Basılı"],
  "إلكتروني": ["Digital", "Dijital"],
  "ورقي ورقمي": ["Print & digital", "Basılı ve dijital"],
  "مؤلف موثّق": ["Verified author", "Doğrulanmış yazar"],
  "مؤلف موثّق لدى الدار": ["Verified author with the house", "Yayınevinde doğrulanmış yazar"],
  "مؤلف لدى الدار": ["House author", "Yayınevi yazarı"],
  "مؤلف الدار": ["House author", "Yayınevi yazarı"],
  "كاتب لدى دار صفقات كتابية": ["Writer with Safaqat Kitabiya", "Safaqat Kitabiya yazarı"],
  "كاتب ومؤلف في دار صفقات كتابية.": ["Writer and author at Safaqat Kitabiya.", "Safaqat Kitabiya'da yazar."],
  "كاتب ومؤلف في دار صفقات كتابية للنشر والتوزيع.": ["Writer and author at Safaqat Kitabiya Publishing & Distribution.", "Safaqat Kitabiya Yayıncılık ve Dağıtım'da yazar."],
  "نتيجة": ["result", "sonuç"],
  "النتائج المعروضة:": ["Results shown:", "Gösterilen sonuçlar:"],
  "عرض كل النتائج": ["View all results", "Tüm sonuçları gör"],
  "نتائج أخرى": ["More results", "Diğer sonuçlar"],
  "بالتصفية الحالية": ["with the current filter", "mevcut filtreyle"],
  "ملقيناش نتائج مطابقة لـ «": ["No matching results for “", "Şunun için eşleşen sonuç yok: “"],
  "مفيش كتب مطابقة للاختيار ده حالياً.": ["No books match this selection right now.", "Şu anda bu seçime uyan kitap yok."],
  "دوّر على اسم المؤلف...": ["Search by author name...", "Yazar adına göre arayın..."],
  "البحث عن مؤلف": ["Search for an author", "Yazar ara"],
  "ملقيناش مؤلفين بالاسم ده حالياً.": ["No authors with that name right now.", "Şu anda bu isimde yazar yok."],
  "تصفية حسب الدولة": ["Filter by country", "Ülkeye göre filtrele"],
  /* ---- الرئيسية والأقسام ---- */
  "أحدث الإصدارات": ["Latest releases", "En yeni yayınlar"],
  "لسّه واصل جديد": ["Just arrived", "Yeni geldi"],
  "أعمال ممكن تعجبك": ["You might also like", "Hoşunuza gidebilecek eserler"],
  "مختارات على ذوقك": ["Picked for your taste", "Zevkinize göre seçildi"],
  "تشكيلة على ذوقنا ليك": ["A selection we picked for you", "Sizin için seçtiğimiz bir derleme"],
  "أقسام المكتبة": ["Library sections", "Kütüphane bölümleri"],
  "الأقسام": ["Sections", "Bölümler"],
  "الأقسام الفرعية": ["Sub-sections", "Alt bölümler"],
  "التصنيف": ["Category", "Kategori"],
  "كل الفروع": ["All branches", "Tüm dallar"],
  "الفرع": ["Branch", "Dal"],
  "المكتبة والإصدارات": ["Library & releases", "Kütüphane ve yayınlar"],
  "المكتبة الكاملة": ["The full library", "Tam kütüphane"],
  "قسم الكتب الورقية": ["Print books section", "Basılı kitaplar bölümü"],
  "قسم الكتب الإلكترونية": ["Digital books section", "Dijital kitaplar bölümü"],
  "الكتب الإلكترونية": ["Digital books", "Dijital kitaplar"],
  "قسم المؤلفين": ["Authors section", "Yazarlar bölümü"],
  "قسم العروض والباكجات": ["Offers & bundles section", "Kampanyalar ve paketler bölümü"],
  "قسم نقاط التوزيع": ["Distribution points section", "Dağıtım noktaları bölümü"],
  "قسم البودكاست": ["Podcast section", "Podcast bölümü"],
  "قسم الإكسسوارات": ["Accessories section", "Aksesuarlar bölümü"],
  "الإكسسوارات الأدبية": ["Literary accessories", "Edebî aksesuarlar"],
  "لا توجد إكسسوارات متوفرة حالياً.": ["No accessories available right now.", "Şu anda aksesuar yok."],
  "طريقة عرض الكتب": ["Book view style", "Kitap görünümü"],
  "عرض الرفوف": ["Shelf view", "Raf görünümü"],
  "رفوف": ["Shelves", "Raflar"],
  "عرض شبكي": ["Grid view", "Izgara görünümü"],
  "شبكي": ["Grid", "Izgara"],
  "عرض أفقي": ["List view", "Liste görünümü"],
  "أفقي": ["List", "Liste"],
  "تحميل المزيد من الكتب": ["Load more books", "Daha fazla kitap yükle"],
  "لفّ في أحدث الروايات والإصدارات واطلبها بكل سهولة، أو اشترك واقرأها في أي وقت من تطبيقنا.": ["Browse the latest novels and releases and order easily, or subscribe and read them anytime in our app.", "En yeni romanlara ve yayınlara göz atıp kolayca sipariş verin ya da abone olup uygulamamızda her zaman okuyun."],
  "إصداراتنا الحلوة جاية في الطريق قريب جداً.": ["Our lovely new releases are coming very soon.", "Güzel yeni yayınlarımız çok yakında geliyor."],
  "اقتباس أدبي متجدد": ["Rotating literary quote", "Dönen edebî alıntı"],
  "الانتقال إلى الاقتباس التالي": ["Go to next quote", "Sonraki alıntıya geç"],
  "اقتباس آخر": ["Another quote", "Başka bir alıntı"],
  "متوقف مؤقتاً أثناء القراءة": ["Paused while reading", "Okurken duraklatıldı"],
  "المقولات المتداولة كل دقيقتين (هيرو الرئيسية وشريط بقية الصفحات)": ["Rotating quotes every two minutes (home hero and the bar on other pages)", "İki dakikada bir dönen alıntılar (ana sayfa ve diğer sayfalardaki şerit)"],
  /* الاقتباسات البذرية — نصوصها تظهر بـ textEn/textTr أو من هذا القاموس */
  "أَعَزُّ مَكانٍ في الدُنى سَرجُ سابِحٍ، وَخَيرُ جَليسٍ في الزَمانِ كِتابُ.": ["The noblest place in the world is the saddle of a swift steed, and the best companion of all time is a book.", "Dünyada en değerli yer hızlı bir atın eyeridir, zamanın en iyi arkadaşı ise bir kitaptır."],
  "الكتاب هو الجليس الذي لا يُطريك، والصديق الذي لا يُغريك، والرفيق الذي لا يملّك.": ["A book is the companion who never flatters you, the friend who never tempts you astray, and the mate who never tires of you.", "Kitap, sizi pohpohlamayan bir yoldaş, ayartmayan bir dost ve sizden hiç bıkmayan bir arkadaştır."],
  "القراءة تصنع إنساناً كاملاً، والمشورة تصنع إنساناً مستعداً، والكتابة تصنع إنساناً دقيقاً.": ["Reading makes a full man, conference a ready man, and writing an exact man.", "Okuma insanı olgunlaştırır, tartışma hazırlar, yazma ise kesinleştirir."],
  "غرفة بلا كتب كجسد بلا روح.": ["A room without books is like a body without a soul.", "Kitapsız bir oda, ruhsuz bir beden gibidir."],
  "القارئ يعيش ألف حياة قبل أن يموت، أما الذي لا يقرأ فيعيش حياة واحدة.": ["A reader lives a thousand lives before he dies; the man who never reads lives only one.", "Bir okur ölmeden önce bin hayat yaşar; hiç okumayan ise yalnızca bir hayat yaşar."],
  "الكتب هي ثروة العالم المخزونة، وأفضل إرث للأجيال والأمم.": ["Books are the treasured wealth of the world and the fittest inheritance of generations and nations.", "Kitaplar dünyanın saklı hazinesidir; kuşakların ve ulusların en uygun mirasıdır."],
  "كل كتاب جديد نافذة هادئة تُفتح على عالم لم نكن لنراه من مكاننا.": ["Every new book is a quiet window opening onto a world we could never have seen from where we stand.", "Her yeni kitap, bulunduğumuz yerden göremeyeceğimiz bir dünyaya açılan sessiz bir penceredir."],
  "في كل صفحة تقلبها أثرٌ يبقى في لغتك، وذائقتك، وطريقتك في رؤية الأشياء.": ["Every page you turn leaves a trace in your language, your taste, and the way you see things.", "Çevirdiğiniz her sayfa, dilinizde, zevkinizde ve şeyleri görme biçiminizde bir iz bırakır."],
  "القراءة تصنع إنساناً كاملاً": ["Reading makes a complete human being", "Okuma insanı olgunlaştırır"],
  /* ---- الكتاب وصفحة التفاصيل ---- */
  "صفحة الكتاب": ["Book page", "Kitap sayfası"],
  "افتح الكتاب": ["Open the book", "Kitabı aç"],
  "أضف للسلة": ["Add to cart", "Sepete ekle"],
  "أضف الورقي للسلة": ["Add print edition to cart", "Basılı baskıyı sepete ekle"],
  "في السلة": ["In cart", "Sepette"],
  "في المفضلة": ["In favorites", "Favorilerde"],
  "إضافة للمفضلة": ["Add to favorites", "Favorilere ekle"],
  "إزالة من المفضلة": ["Remove from favorites", "Favorilerden kaldır"],
  "تم حفظ الكتاب في المفضلة.": ["Book saved to favorites.", "Kitap favorilere kaydedildi."],
  "تمت إزالة الكتاب من المفضلة.": ["Book removed from favorites.", "Kitap favorilerden kaldırıldı."],
  "اتحفظ في المفضلة.": ["Saved to favorites.", "Favorilere kaydedildi."],
  "اتشال من المفضلة.": ["Removed from favorites.", "Favorilerden kaldırıldı."],
  "تعذر تحديث المفضلة حالياً.": ["Couldn't update favorites right now.", "Favoriler şu anda güncellenemedi."],
  "سجّل دخولك عشان تحفظ الكتب في مفضلتك وترجع لها في أي وقت.": ["Sign in to save books to your favorites and return to them anytime.", "Kitapları favorilerinize kaydetmek ve her zaman dönmek için giriş yapın."],
  "سجّل دخولك عشان تحفظ الكتاب في المفضلة.": ["Sign in to save this book to favorites.", "Bu kitabı favorilere kaydetmek için giriş yapın."],
  "سجّل دخولك عشان تحفظ كتبك المفضلة وتتابع المؤلفين.": ["Sign in to save your favorite books and follow authors.", "Favori kitaplarınızı kaydetmek ve yazarları takip etmek için giriş yapın."],
  "نبذة عن الكتاب": ["About the book", "Kitap hakkında"],
  "النبذة": ["Synopsis", "Tanıtım"],
  "لسّه ما انضافتش نبذة للكتاب ده.": ["No synopsis has been added for this book yet.", "Bu kitap için henüz tanıtım eklenmedi."],
  "الصفحات": ["Pages", "Sayfa"],
  "سنة الإصدار": ["Publication year", "Yayın yılı"],
  "تاريخ الإصدار": ["Release date", "Yayın tarihi"],
  "إصدار": ["Release", "Yayın"],
  "سلسلة": ["Series", "Seri"],
  "سلسلة جديدة": ["New series", "Yeni seri"],
  "الوصف": ["Description", "Açıklama"],
  "رواية": ["Novel", "Roman"],
  "كتاباً": ["books", "kitap"],
  "قارئ": ["reader", "okur"],
  "الغلاف الخلفي لـ": ["Back cover of", "Arka kapak:"],
  "اسحب الكتاب ولفّه 360°": ["Drag the book and spin it 360°", "Kitabı sürükleyip 360° çevirin"],
  "لفّ الأيقونة 360° بيدك": ["Spin the icon 360° by hand", "Simgeyi elinizle 360° çevirin"],
  "هذا الكتاب غير متاح للشراء الورقي حالياً.": ["This book is not available for print purchase right now.", "Bu kitap şu anda basılı olarak satın alınamıyor."],
  "هذا المنتج غير متاح للشراء حالياً.": ["This product is not available for purchase right now.", "Bu ürün şu anda satın alınamıyor."],
  "النسخة الورقية غير متوفرة حالياً": ["The print edition is currently unavailable", "Basılı baskı şu anda mevcut değil"],
  "أعلمني أول ما يتوفر تاني": ["Notify me when it's back", "Tekrar gelince haber ver"],
  "أعلمني": ["Notify me", "Haber ver"],
  "سجّلنا طلبك! أول ما يتوفر الكتاب هنبلغك على طول.": ["Request noted! We'll let you know as soon as the book is available.", "Talebiniz alındı! Kitap gelir gelmez size haber vereceğiz."],
  "تم تسجيل التنبيه": ["Alert registered", "Bildirim kaydedildi"],
  "سجّل دخولك عشان نقدر نبلغك أول ما تتوفر النسخة الورقية.": ["Sign in so we can notify you as soon as the print edition is available.", "Basılı baskı gelir gelmez haber verebilmemiz için giriş yapın."],
  "اقرأها رقمياً في تطبيق SAAD": ["Read it digitally in the SAAD app", "SAAD uygulamasında dijital okuyun"],
  "اقرأها رقمياً في تطبيق": ["Read it digitally in the", "Şu uygulamada dijital okuyun:"],
  "النسخة الرقمية محمية وتُفتح داخل تطبيق «": ["The digital edition is protected and opens inside the “", "Dijital baskı korumalıdır ve şu uygulamada açılır: “"],
  "افتح في SAAD": ["Open in SAAD", "SAAD'da aç"],
  "تم نسخ رابط الكتاب، تقدر تشاركه دلوقتي.": ["Book link copied — you can share it now.", "Kitap bağlantısı kopyalandı — şimdi paylaşabilirsiniz."],
  "تعذر نسخ رابط الكتاب تلقائياً.": ["Couldn't copy the book link automatically.", "Kitap bağlantısı otomatik kopyalanamadı."],
  "تعاقدات مرتبطة بهذا الكتاب": ["Contracts related to this book", "Bu kitapla ilgili sözleşmeler"],
  "ملقيناش الكتاب ده، يمكن اتنقل أو اتمسح.": ["We couldn't find this book; it may have moved or been removed.", "Bu kitabı bulamadık; taşınmış veya kaldırılmış olabilir."],
  "ملقيناش الكتاب ده، يمكن اتنقل أو اتمسح. رجوع للمكتبة": ["We couldn't find this book; it may have moved or been removed. Back to library", "Bu kitabı bulamadık; taşınmış veya kaldırılmış olabilir. Kütüphaneye dön"],
  "رجوع للمكتبة": ["Back to library", "Kütüphaneye dön"],
  "لفّ في المكتبة": ["Browse the library", "Kütüphaneye göz at"],
  "تصفح المكتبة": ["Browse the library", "Kütüphaneye göz at"],
  "كمّل تصفح المكتبة": ["Keep browsing the library", "Kütüphaneye göz atmaya devam edin"],
  /* ---- التقييمات والتعليقات ---- */
  "التقييمات وآراء القراء": ["Ratings & reader reviews", "Puanlar ve okur yorumları"],
  "تقييمات القراء": ["Reader ratings", "Okur puanları"],
  "تقييم": ["Rating", "Puan"],
  "قيّم الكتاب": ["Rate the book", "Kitabı puanlayın"],
  "شارك برأيك في الكتاب": ["Share your opinion of the book", "Kitap hakkındaki görüşünüzü paylaşın"],
  "رأيك في الكتاب (اختياري)": ["Your opinion of the book (optional)", "Kitap hakkındaki görüşünüz (isteğe bağlı)"],
  "اكتب انطباعك عن القصة والأسلوب...": ["Write your impression of the story and style...", "Hikâye ve üslup hakkındaki izleniminizi yazın..."],
  "نشر التقييم": ["Publish rating", "Puanı yayınla"],
  "نعم، انشر التقييم": ["Yes, publish rating", "Evet, puanı yayınla"],
  "عدّل تقييمك": ["Edit your rating", "Puanınızı düzenleyin"],
  "عدّل تقييمك لـ «": ["Edit your rating for “", "Şunun için puanınızı düzenleyin: “"],
  "حفظ تعديل التقييم": ["Save rating edit", "Puan düzenlemesini kaydet"],
  "حذف التقييم": ["Delete rating", "Puanı sil"],
  "حذف تقييمك": ["Delete your rating", "Puanınızı silin"],
  "نعم، احذف التقييم": ["Yes, delete rating", "Evet, puanı sil"],
  "هل أنت متأكد من حذف تقييمك لهذا الكتاب؟": ["Are you sure you want to delete your rating for this book?", "Bu kitap için puanınızı silmek istediğinizden emin misiniz?"],
  "تم تحديث تقييمك بنجاح.": ["Your rating was updated.", "Puanınız güncellendi."],
  "تم حذف تقييمك بنجاح.": ["Your rating was deleted.", "Puanınız silindi."],
  "شكراً على تقييمك.": ["Thanks for your rating.", "Puanınız için teşekkürler."],
  "تقييمك بـ": ["Your rating:", "Puanınız:"],
  "من 5 نجوم لكتاب «": ["out of 5 stars for “", "5 yıldız üzerinden, kitap: “"],
  "لسّه مفيش تقييمات — خليك أول من يقيّم الكتاب.": ["No ratings yet — be the first to rate this book.", "Henüz puan yok — bu kitabı ilk puanlayan siz olun."],
  "تقييم الكتب متاح للمسجلين فقط — سجّل دخولك بجوجل في ثانية.": ["Rating books is for registered users only — sign in with Google in a second.", "Kitap puanlama yalnızca kayıtlı kullanıcılar içindir — Google ile bir saniyede giriş yapın."],
  "التقييم متاح مرة واحدة لكل كتاب (وتقدر تعدّله في أي وقت):": ["You can rate each book once (and edit it anytime):", "Her kitabı bir kez puanlayabilirsiniz (ve her zaman düzenleyebilirsiniz):"],
  "سجّل دخولك عشان تتفاعل مع التقييمات.": ["Sign in to interact with ratings.", "Puanlarla etkileşmek için giriş yapın."],
  "سجّل دخولك عشان تتفاعل.": ["Sign in to interact.", "Etkileşmek için giriş yapın."],
  "لسّه مفيش تعليقات هنا — افتح باب النقاش.": ["No comments here yet — start the discussion.", "Burada henüz yorum yok — tartışmayı başlatın."],
  "اكتب تعليقك الأول.": ["Write your first comment.", "İlk yorumunuzu yazın."],
  "نشر التعليق": ["Post comment", "Yorumu yayınla"],
  "انشر التعليق": ["Post the comment", "Yorumu yayınla"],
  "نعم، انشر التعليق": ["Yes, post comment", "Evet, yorumu yayınla"],
  "هل أنت متأكد من نشر هذا التعليق في صفحة الكتاب؟": ["Are you sure you want to post this comment on the book page?", "Bu yorumu kitap sayfasında yayınlamak istediğinizden emin misiniz?"],
  "تم نشر تعليقك بنجاح.": ["Your comment was posted.", "Yorumunuz yayınlandı."],
  "حذف التعليق": ["Delete comment", "Yorumu sil"],
  "هل أنت متأكد من حذف هذا التعليق نهائياً؟": ["Are you sure you want to permanently delete this comment?", "Bu yorumu kalıcı olarak silmek istediğinizden emin misiniz?"],
  "تم حذف التعليق.": ["Comment deleted.", "Yorum silindi."],
  "اكتب ردك على التعليق": ["Write your reply to the comment", "Yoruma yanıtınızı yazın"],
  "اكتب ردك هنا...": ["Write your reply here...", "Yanıtınızı buraya yazın..."],
  "اكتب ردك الأول.": ["Write your first reply.", "İlk yanıtınızı yazın."],
  "إرسال الرد": ["Send reply", "Yanıtı gönder"],
  "نشر الرد": ["Post reply", "Yanıtı yayınla"],
  "نعم، أرسل الرد": ["Yes, send reply", "Evet, yanıtı gönder"],
  "هل أنت متأكد من إرسال هذا الرد؟": ["Are you sure you want to send this reply?", "Bu yanıtı göndermek istediğinizden emin misiniz?"],
  "تمت إضافة ردك بنجاح.": ["Your reply was added.", "Yanıtınız eklendi."],
  "حذف الرد": ["Delete reply", "Yanıtı sil"],
  "إلغاء إرسال الرد": ["Cancel sending reply", "Yanıt göndermeyi iptal et"],
  "سجّل دخولك عشان تشارك في النقاش.": ["Sign in to join the discussion.", "Tartışmaya katılmak için giriş yapın."],
  "سجّل دخولك عشان تقدر ترد.": ["Sign in so you can reply.", "Yanıt verebilmek için giriş yapın."],
  "مفيد (": ["Helpful (", "Faydalı ("],
  /* ---- المؤلفون والمقتطفات ---- */
  "صفحة المؤلف": ["Author page", "Yazar sayfası"],
  "المؤلف": ["Author", "Yazar"],
  "تعرّف على مؤلفي وكتّاب": ["Meet the authors and writers of", "Yazarlarıyla tanışın:"],
  "وتابع أحدث إصداراتهم ومقتطفاتهم.": ["and follow their latest releases and excerpts.", "ve en yeni yayınlarını ve alıntılarını takip edin."],
  "متابع": ["follower", "takipçi"],
  "المتابعون": ["Followers", "Takipçiler"],
  "متابَع": ["Following", "Takip ediliyor"],
  "تابع المؤلف": ["Follow author", "Yazarı takip et"],
  "تتابع المؤلف": ["You follow this author", "Bu yazarı takip ediyorsunuz"],
  "أصبحت تتابع": ["You are now following", "Artık takip ediyorsunuz:"],
  "تمت المتابعة": ["Following", "Takip edildi"],
  "تم إلغاء متابعة": ["Unfollowed", "Takip bırakıldı:"],
  "تابعه": ["Follow", "Takip et"],
  "لا تتابع أي مؤلف حالياً.": ["You don't follow any author yet.", "Henüz hiçbir yazarı takip etmiyorsunuz."],
  "مؤلفون أتابعهم (": ["Authors I follow (", "Takip ettiğim yazarlar ("],
  "سجّل دخولك عشان تتابع الكاتب وتوصلك أخباره أول بأول.": ["Sign in to follow the writer and get their news first.", "Yazarı takip etmek ve haberlerini ilk almak için giriş yapın."],
  "إصداراته (": ["Their releases (", "Yayınları ("],
  "أعمالك المنشورة": ["Your published works", "Yayınlanan eserleriniz"],
  "إجمالي القراءات": ["Total reads", "Toplam okuma"],
  "لسّه مفيش إصدارات منشورة للمؤلف ده.": ["This author has no published releases yet.", "Bu yazarın henüz yayınlanmış eseri yok."],
  "مقتطفات المؤلفين": ["Author excerpts", "Yazar alıntıları"],
  "جميع كتب ومقتطفات المؤلف": ["All the author's books & excerpts", "Yazarın tüm kitapları ve alıntıları"],
  "الكاتب لسه ما نشرش مقتطفات أو تحديثات هنا.": ["The writer hasn't posted excerpts or updates here yet.", "Yazar burada henüz alıntı veya güncelleme paylaşmadı."],
  "شارك قراءك خاطرة أدبية أو موعد إصدارك القادم...": ["Share a literary thought or your next release date with your readers...", "Okurlarınızla edebî bir düşünce veya sonraki yayın tarihinizi paylaşın..."],
  "انشر مقتطفاً أو تحديثاً لقرائك": ["Post an excerpt or update for your readers", "Okurlarınız için bir alıntı veya güncelleme yayınlayın"],
  "نشر المقتطف": ["Post excerpt", "Alıntıyı yayınla"],
  "حذف المقتطف": ["Delete excerpt", "Alıntıyı sil"],
  "مشاركة صفحة المؤلف": ["Share author page", "Yazar sayfasını paylaş"],
  "تم نسخ رابط صفحة المؤلف.": ["Author page link copied.", "Yazar sayfası bağlantısı kopyalandı."],
  "تعذر نسخ رابط صفحة المؤلف تلقائياً.": ["Couldn't copy the author page link automatically.", "Yazar sayfası bağlantısı otomatik kopyalanamadı."],
  "افتح صفحة المؤلف في تطبيق SAAD": ["Open the author page in the SAAD app", "Yazar sayfasını SAAD uygulamasında açın"],
  "ملقيناش صفحة المؤلف ده. رجوع للمؤلفين": ["We couldn't find this author's page. Back to authors", "Bu yazarın sayfasını bulamadık. Yazarlara dön"],
  "ملقيناش صفحة المؤلف ده.": ["We couldn't find this author's page.", "Bu yazarın sayfasını bulamadık."],
  "رجوع للمؤلفين": ["Back to authors", "Yazarlara dön"],
  "لوحة المؤلف": ["Author dashboard", "Yazar paneli"],
  "تعديل صفحتك كمؤلف": ["Edit your author page", "Yazar sayfanızı düzenleyin"],
  "هل أنت هذا الكاتب؟ وثّق حسابك": ["Are you this writer? Verify your account", "Bu yazar siz misiniz? Hesabınızı doğrulayın"],
  "توثيق حساب الكاتب": ["Verify writer account", "Yazar hesabını doğrula"],
  "تعاقدات المؤلف مع الدار": ["The author's contracts with the house", "Yazarın yayıneviyle sözleşmeleri"],
  "تعاقدات أخرى لنفس المؤلف": ["Other contracts by the same author", "Aynı yazarın diğer sözleşmeleri"],
  "من مؤلفي الدار": ["From our authors", "Yazarlarımızdan"],
  "مؤلفاً لدى الدار": ["authors with the house", "yayınevi yazarı"],
  /* ---- السلة وإتمام الطلب ---- */
  "افتح السلة": ["Open cart", "Sepeti aç"],
  "حسابك والسلة": ["Your account & cart", "Hesabınız ve sepet"],
  "سلتك فارغة حالياً": ["Your cart is currently empty", "Sepetiniz şu anda boş"],
  "سلتك فارغة حالياً.": ["Your cart is currently empty.", "Sepetiniz şu anda boş."],
  "تصفح أحدث الروايات والكتب والباكجات وأضف ما يعجبك هنا.": ["Browse the latest novels, books and bundles and add what you like here.", "En yeni romanlara, kitaplara ve paketlere göz atıp beğendiklerinizi buraya ekleyin."],
  "لسّه فيه كتب حلوة مستنياك في السلة، كمّل طلبك قبل ما تخلص النسخ.": ["There are still lovely books waiting in your cart — complete your order before copies run out.", "Sepetinizde hâlâ güzel kitaplar bekliyor — kopyalar bitmeden siparişinizi tamamlayın."],
  "كمّل طلبك": ["Complete your order", "Siparişinizi tamamlayın"],
  "عندك (": ["You have (", "Sepetinizde ("],
  "منتج مستنيك في السلة — كمّل طلبك دلوقتي قبل ما تخلص النسخ.": ["item(s) waiting in your cart — complete your order now before copies run out.", "ürün bekliyor — kopyalar bitmeden siparişinizi şimdi tamamlayın."],
  "محتويات السلة (": ["Cart contents (", "Sepet içeriği ("],
  "حذف من السلة": ["Remove from cart", "Sepetten kaldır"],
  "إزالة منتج من السلة": ["Remove item from cart", "Ürünü sepetten kaldır"],
  "تمت إزالة المنتج من السلة.": ["Item removed from cart.", "Ürün sepetten kaldırıldı."],
  "تفريغ السلة": ["Empty cart", "Sepeti boşalt"],
  "تفريغ السلة بالكامل": ["Empty the whole cart", "Sepetin tamamını boşalt"],
  "هل أنت متأكد من حذف جميع المنتجات الموجودة في السلة؟": ["Are you sure you want to remove all items in the cart?", "Sepetteki tüm ürünleri kaldırmak istediğinizden emin misiniz?"],
  "نعم، فرّغ السلة": ["Yes, empty cart", "Evet, sepeti boşalt"],
  "تم تفريغ السلة.": ["Cart emptied.", "Sepet boşaltıldı."],
  "جاري التفريغ...": ["Emptying...", "Boşaltılıyor..."],
  "جاري الإضافة...": ["Adding...", "Ekleniyor..."],
  "تمت الإضافة": ["Added", "Eklendi"],
  "تمت الإضافة للسلة": ["Added to cart", "Sepete eklendi"],
  "تمت إضافة «": ["Added “", "Eklendi: “"],
  "» إلى السلة.": ["” to the cart.", "” sepete eklendi."],
  "» إلى سلتك (": ["” to your cart (", "” sepetinize eklendi ("],
  "أضيف «": ["Add “", "Eklensin mi: “"],
  "» إلى سلتك الآن؟": ["” to your cart now?", "” şimdi sepetinize eklensin mi?"],
  "نعم، أضفها للسلة": ["Yes, add it to cart", "Evet, sepete ekle"],
  "اتحط": ["Added", "Eklendi"],
  "بقوا في السلة": ["are now in the cart", "artık sepette"],
  "في سلتك (": ["in your cart (", "sepetinizde ("],
  "وصلت لأقصى كمية متاحة من «": ["You've reached the maximum available quantity of “", "Şunun için en yüksek adede ulaştınız: “"],
  "وصلت لأقصى كمية متاحة في المخزون.": ["You've reached the maximum quantity in stock.", "Stoktaki en yüksek adede ulaştınız."],
  "وصلت الحد الأقصى (": ["You've reached the maximum (", "En yüksek sınıra ulaştınız ("],
  "» غير متاح للشراء حالياً (سعر أو مخزون غير صالح)، احذفه من السلة وحاول مجدداً.": ["” is not available for purchase right now (invalid price or stock); remove it from the cart and try again.", "” şu anda satın alınamıyor (geçersiz fiyat veya stok); sepetten kaldırıp tekrar deneyin."],
  "» — قد يكون غير متاح للشراء الورقي حالياً.": ["” — may not be available for print purchase right now.", "” — şu anda basılı olarak satın alınamayabilir."],
  "» مش متاح حالياً.": ["” is not available right now.", "” şu anda mevcut değil."],
  "تعذّرت إضافة «": ["Couldn't add “", "Eklenemedi: “"],
  "إجمالي الطلب غير صالح، راجع سلتك وحاول مجدداً.": ["The order total is invalid; review your cart and try again.", "Sipariş toplamı geçersiz; sepetinizi gözden geçirip tekrar deneyin."],
  "منتجات هذا الطلب غير متاحة للشراء حالياً.": ["This order's items are not available for purchase right now.", "Bu siparişin ürünleri şu anda satın alınamıyor."],
  "إتمام الشراء في المتجر": ["Checkout in the store", "Mağazada ödeme"],
  "إكمال الطلب وإصدار الفاتورة": ["Complete order & issue invoice", "Siparişi tamamla ve fatura oluştur"],
  "بيانات التوصيل وإصدار الفاتورة": ["Delivery details & invoice", "Teslimat bilgileri ve fatura"],
  "تأكيد اعتماد الطلب": ["Confirm order approval", "Sipariş onayını doğrula"],
  "نعم، اعتمد الطلب": ["Yes, approve order", "Evet, siparişi onayla"],
  "إصدار الطلب": ["Place order", "Siparişi oluştur"],
  "تم تأكيد طلبك وإصدار فاتورتك بنجاح": ["Your order was confirmed and your invoice issued", "Siparişiniz onaylandı ve faturanız oluşturuldu"],
  "حُفظ طلبك بانتظار الدفع؛ أكمل الدفع الإلكتروني من «طلباتي».": ["Your order is saved awaiting payment; complete online payment from “My orders”.", "Siparişiniz ödeme bekliyor; çevrimiçi ödemeyi “Siparişlerim”den tamamlayın."],
  "حُفظ طلبك، وتعذر حفظ العنوان في حسابك؛ أضفه من «عناويني».": ["Your order was saved, but the address couldn't be saved to your account; add it from “My addresses”.", "Siparişiniz kaydedildi ancak adres hesabınıza kaydedilemedi; “Adreslerim”den ekleyin."],
  "تعذر إتمام الطلب حالياً (": ["Couldn't complete the order right now (", "Sipariş şu anda tamamlanamadı ("],
  "تعذّر تنفيذ الطلب لحظياً، جرّب مرة أخرى أو افتح القسم مباشرة.": ["Couldn't process the request right now; try again or open the section directly.", "İstek şu anda işlenemedi; tekrar deneyin veya bölümü doğrudan açın."],
  "حصل خطأ أثناء حفظ الطلب.": ["An error occurred while saving the order.", "Sipariş kaydedilirken bir hata oluştu."],
  "تعذر حفظ الطلب حالياً.": ["Couldn't save the order right now.", "Sipariş şu anda kaydedilemedi."],
  "الشراء كضيف دون حساب": ["Buy as guest without an account", "Hesapsız misafir olarak satın al"],
  "الشراء بحساب مسجل وبريد موثّق فقط.": ["Purchasing requires a registered account with a verified email.", "Satın alma, doğrulanmış e-postası olan kayıtlı bir hesap gerektirir."],
  "الشراء بحساب موثّق فقط. سجّل دخولك ووثّق بريدك ثم حاول مجدداً.": ["Purchasing requires a verified account. Sign in, verify your email, then try again.", "Satın alma doğrulanmış hesap gerektirir. Giriş yapın, e-postanızı doğrulayın ve tekrar deneyin."],
  "وثّق بريدك الإلكتروني أولاً لإتمام الشراء، ثم حاول مجدداً.": ["Verify your email first to complete the purchase, then try again.", "Satın almayı tamamlamak için önce e-postanızı doğrulayın, sonra tekrar deneyin."],
  "سجّل دخولك بحساب موثّق لإتمام الشراء وحفظ طلباتك ومفضلتك": ["Sign in with a verified account to complete purchases and save your orders and favorites", "Satın almayı tamamlamak ve siparişlerinizi ve favorilerinizi kaydetmek için doğrulanmış hesapla giriş yapın"],
  "بياناتك تُحفظ مؤقتاً تلقائياً لكي لا تفقدها عند الانتقال لتطبيق البنك.": ["Your details are temporarily auto-saved so you don't lose them when switching to your banking app.", "Bilgileriniz, bankacılık uygulamanıza geçerken kaybolmaması için geçici olarak otomatik kaydedilir."],
  /* ---- الكوبونات ---- */
  "كوبون خصم (كوبون واحد لكل طلب)": ["Discount coupon (one coupon per order)", "İndirim kuponu (sipariş başına bir kupon)"],
  "كوبون خصم (اختياري)": ["Discount coupon (optional)", "İndirim kuponu (isteğe bağlı)"],
  "اكتب رمز الكوبون هنا...": ["Type the coupon code here...", "Kupon kodunu buraya yazın..."],
  "اكتب رمز الكوبون...": ["Type the coupon code...", "Kupon kodunu yazın..."],
  "اكتب رمز الكوبون الأول.": ["Type the coupon code first.", "Önce kupon kodunu yazın."],
  "رمز الكوبون غير صحيح.": ["The coupon code is incorrect.", "Kupon kodu yanlış."],
  "تم تطبيق كوبون": ["Coupon applied:", "Kupon uygulandı:"],
  "بنجاح.": ["successfully.", "başarıyla."],
  "تمت إزالة الكوبون.": ["Coupon removed.", "Kupon kaldırıldı."],
  "هذا الكوبون مخصص لباقات الاشتراك وليس للكتب.": ["This coupon is for subscription plans, not books.", "Bu kupon kitaplar için değil, abonelik paketleri içindir."],
  "هذا الكوبون مخصص للكتب وليس لباقات الاشتراك.": ["This coupon is for books, not subscription plans.", "Bu kupon abonelik paketleri için değil, kitaplar içindir."],
  "الكوبون لا يسري على أي كتاب في سلتك (تحقق من الكتب/الفئات/الفروع المشمولة).": ["The coupon doesn't apply to any book in your cart (check included books/categories/branches).", "Kupon, sepetinizdeki hiçbir kitaba uygulanmıyor (dahil kitapları/kategorileri/dalları kontrol edin)."],
  "يمكن استخدام كوبون واحد فقط في الطلب، قارن واختر الأفضل لك:": ["Only one coupon can be used per order; compare and pick the best for you:", "Sipariş başına yalnızca bir kupon kullanılabilir; karşılaştırıp sizin için en iyisini seçin:"],
  "الكوبون الحالي": ["Current coupon", "Mevcut kupon"],
  "الكوبون الجديد": ["New coupon", "Yeni kupon"],
  "الإبقاء عليه": ["Keep it", "Onu koru"],
  "اختر الكوبون الأنسب لك": ["Choose the coupon that suits you best", "Size en uygun kuponu seçin"],
  "استخدم «": ["Use “", "Kullan: “"],
  "على هذا الطلب.": ["on this order.", "bu siparişte."],
  "» على هذا الطلب.": ["” on this order.", "” bu siparişte."],
  "الحد الأدنى لتفعيل هذا الكوبون": ["Minimum to activate this coupon", "Bu kuponu etkinleştirmek için en az"],
  "الحد الأدنى للكوبون": ["Coupon minimum", "Kupon alt sınırı"],
  "هذا الكوبون لم يبدأ بعد؛ يبدأ في": ["This coupon hasn't started yet; it starts on", "Bu kupon henüz başlamadı; başlangıç:"],
  "انتهت صلاحية الكوبون.": ["The coupon has expired.", "Kuponun süresi doldu."],
  "الكوبون موقوف حالياً.": ["The coupon is currently suspended.", "Kupon şu anda askıya alınmış."],
  "استُنفدت مرات استخدام الكوبون.": ["The coupon's uses are exhausted.", "Kuponun kullanım hakkı doldu."],
  "هذا الكوبون بعملة": ["This coupon is in currency", "Bu kupon şu para biriminde:"],
  "ولا يسري على طلبات": ["and doesn't apply to orders in", "ve şu para birimindeki siparişlere uygulanmaz:"],
  "يُطبّق تلقائياً عند اختيار باقتك.": ["applied automatically when you choose your plan.", "paketinizi seçtiğinizde otomatik uygulanır."],
  "تم تفعيل خصم تلقائي بقيمة": ["Automatic discount activated worth", "Otomatik indirim etkinleştirildi:"],
  /* ---- الشحن والعناوين ---- */
  "الشحن:": ["Shipping:", "Kargo:"],
  "مدة التوصيل التقديرية:": ["Estimated delivery time:", "Tahmini teslimat süresi:"],
  "مدة التوصيل": ["Delivery time", "Teslimat süresi"],
  "يُؤكَّد لاحقاً": ["To be confirmed later", "Daha sonra onaylanacak"],
  "يُؤكَّد قبل الشحن": ["Confirmed before shipping", "Kargodan önce onaylanır"],
  "يُحسب باختيار الدولة والمحافظة والمدينة عند إتمام الطلب": ["Calculated by choosing country, governorate and city at checkout", "Ödeme sırasında ülke, il ve şehir seçilerek hesaplanır"],
  "الإجمالي قبل الشحن النهائي": ["Total before final shipping", "Son kargodan önce toplam"],
  "والشحن يُحسم من إعداد الدار عند الاعتماد": ["and shipping is settled from the house settings upon approval", "ve kargo, onay sırasında yayınevi ayarlarından belirlenir"],
  "جاري حساب الشحن لمنطقتك…": ["Calculating shipping for your area…", "Bölgeniz için kargo hesaplanıyor…"],
  "جارٍ حساب الشحن...": ["Calculating shipping...", "Kargo hesaplanıyor..."],
  "تعذر حساب الشحن الآن؛ تحقق من اختيار الدولة والمحافظة والمدينة ثم أعد المحاولة.": ["Couldn't calculate shipping now; check your country, governorate and city selection, then try again.", "Kargo şu anda hesaplanamadı; ülke, il ve şehir seçiminizi kontrol edip tekrar deneyin."],
  "تعذر حساب الشحن (": ["Couldn't calculate shipping (", "Kargo hesaplanamadı ("],
  "تعذر قراءة إعداد الشحن (": ["Couldn't read shipping settings (", "Kargo ayarları okunamadı ("],
  "تعذر قراءة مناطق الشحن.": ["Couldn't read shipping zones.", "Kargo bölgeleri okunamadı."],
  "اختر الدولة والمحافظة والمدينة لحساب الشحن ومدة التوصيل من إعدادات الدار.": ["Choose country, governorate and city to calculate shipping and delivery time from the house settings.", "Kargo ve teslimat süresini yayınevi ayarlarından hesaplamak için ülke, il ve şehir seçin."],
  "ابحث عن منطقتك في أي مكان بالعالم واخترها أو اكتبها؛ إن كان سعر شحنها مضبوطاً ظهر هنا، وإلا أتمم طلبك ويُؤكَّد السعر معك.": ["Search for your area anywhere in the world and select or type it; if its shipping price is set it appears here, otherwise complete your order and the price will be confirmed with you.", "Dünyanın her yerinde bölgenizi arayıp seçin veya yazın; kargo fiyatı tanımlıysa burada görünür, değilse siparişinizi tamamlayın, fiyat sizinle onaylanır."],
  "ابدأ بكتابة اسم مدينتك أو محافظتك أو بلدك في أي مكان بالعالم، وسنقترح عليك المناطق المطابقة.": ["Start typing your city, governorate or country anywhere in the world, and we'll suggest matching areas.", "Dünyanın her yerinde şehrinizi, ilinizi veya ülkenizi yazmaya başlayın, eşleşen bölgeleri önerelim."],
  "ابحث بمدينتك أو محافظتك في أي مكان بالعالم؛ مناطق الشحن للسعر فقط ولا تمنع الطلب.": ["Search by your city or governorate anywhere in the world; shipping zones are for pricing only and never block ordering.", "Dünyanın her yerinde şehriniz veya ilinizle arayın; kargo bölgeleri yalnızca fiyat içindir, siparişi asla engellemez."],
  "ابحث بمدينتك أو محافظتك واختر أدق منطقة؛ هذا عنوان هذا الطلب ويمكن تغييره دون تغيير منطقة حسابك.": ["Search by your city or governorate and choose the most precise area; this is this order's address and can change without changing your account area.", "Şehriniz veya ilinizle arayıp en kesin bölgeyi seçin; bu, bu siparişin adresidir ve hesap bölgenizi değiştirmeden değişebilir."],
  "يمكنك إتمام الطلب من منطقتك؛ سعر الشحن غير مضبوط لها بعد وسيُؤكَّد معك من الدار قبل الشحن.": ["You can complete your order from your area; its shipping price isn't set yet and will be confirmed with you before shipping.", "Bölgenizden siparişinizi tamamlayabilirsiniz; kargo fiyatı henüz tanımlı değil, kargodan önce sizinle onaylanacak."],
  "يمكنك إتمام الطلب من منطقتك؛ سعر الشحن يُؤكَّد معك من الدار قبل الشحن.": ["You can complete your order from your area; the shipping price will be confirmed with you before shipping.", "Bölgenizden siparişinizi tamamlayabilirsiniz; kargo fiyatı kargodan önce sizinle onaylanacak."],
  "يمكنك إتمام الطلب؛ سعر الشحن يُؤكَّد معك من الدار قبل الشحن.": ["You can complete your order; the shipping price will be confirmed with you before shipping.", "Siparişinizi tamamlayabilirsiniz; kargo fiyatı kargodan önce sizinle onaylanacak."],
  "الطلب متاح من أي منطقة؛ سعر الشحن يُؤكَّد معك من الدار": ["Ordering is available from any area; the shipping price is confirmed with you by the house", "Her bölgeden sipariş verilebilir; kargo fiyatı yayınevi tarafından sizinle onaylanır"],
  "الطلب متاح من أي منطقة في العالم؛ إن لم يكن سعر شحن منطقتك مضبوطاً أتمم طلبك وسيُؤكَّد السعر معك من الدار قبل الشحن. التفاصيل ومناطق التوصيل المضبوطة حالياً في صفحة الشحن المرتبطة من تذييل المتجر.": ["Ordering is available from anywhere in the world; if your area's shipping price isn't set, complete your order and the price will be confirmed with you before shipping. Details and currently configured delivery areas are on the shipping page linked in the store footer.", "Dünyanın her yerinden sipariş verilebilir; bölgenizin kargo fiyatı tanımlı değilse siparişinizi tamamlayın, fiyat kargodan önce sizinle onaylanır. Ayrıntılar ve şu anda tanımlı teslimat bölgeleri, mağaza alt bilgisindeki kargo sayfasındadır."],
  "عند إتمام طلب كتاب ورقي تختار الدولة والمحافظة/المنطقة والمدينة، فيعرض المتجر سعر الشحن ومدة التوصيل التقديرية من إعدادات الدار قبل اعتماد الطلب، ويظهران في السلة والطلب والفاتورة.": ["When ordering a print book you choose country, governorate/region and city; the store shows the shipping price and estimated delivery time from the house settings before approving the order, and they appear in the cart, order and invoice.", "Basılı kitap sipariş ederken ülke, il/bölge ve şehir seçersiniz; mağaza, siparişi onaylamadan önce yayınevi ayarlarından kargo fiyatını ve tahmini teslimat süresini gösterir; bunlar sepette, siparişte ve faturada görünür."],
  "منطقتي للشحن": ["My shipping area", "Kargo bölgem"],
  "منطقة الشحن": ["Shipping area", "Kargo bölgesi"],
  "منطقة التوصيل *": ["Delivery area *", "Teslimat bölgesi *"],
  "منطقتك *": ["Your area *", "Bölgeniz *"],
  "ابحث عن منطقتك": ["Search for your area", "Bölgenizi arayın"],
  "اكتب مدينتك أو محافظتك أو بلدك…": ["Type your city, governorate or country…", "Şehrinizi, ilinizi veya ülkenizi yazın…"],
  "اكتب منطقتك أو اخترها من أي مكان بالعالم قبل اعتماد الطلب.": ["Type or choose your area anywhere in the world before approving the order.", "Siparişi onaylamadan önce dünyanın her yerinden bölgenizi yazın veya seçin."],
  "اختر منطقة التوصيل (البلد/المحافظة/المدينة).": ["Choose the delivery area (country/governorate/city).", "Teslimat bölgesini seçin (ülke/il/şehir)."],
  "مسح المنطقة": ["Clear area", "Bölgeyi temizle"],
  "حُفظت منطقتك في حسابك وستُستخدم افتراضياً لطلباتك.": ["Your area was saved to your account and will be used by default for your orders.", "Bölgeniz hesabınıza kaydedildi ve siparişleriniz için varsayılan olarak kullanılacak."],
  "بلدك ومحافظتك ومدينتك الحقيقية لازمة لحساب الشحن وتوصيل الكتب الورقية، وتُستخدم افتراضياً في طلباتك مع إمكان تغيير عنوان طلب بعينه عند إتمامه.": ["Your real country, governorate and city are needed to calculate shipping and deliver print books; they're used by default for your orders, and a specific order's address can be changed at checkout.", "Gerçek ülkeniz, iliniz ve şehriniz kargoyu hesaplamak ve basılı kitapları teslim etmek için gereklidir; siparişlerinizde varsayılan olarak kullanılır, belirli bir siparişin adresi ödeme sırasında değiştirilebilir."],
  "نحتاج بلدك ومحافظتك ومدينتك الحقيقية لحساب الشحن وتوصيل الكتب الورقية إليك، ولا نطلب ما لا يلزم. يمكنك تعديلها متى شئت من الإعدادات.": ["We need your real country, governorate and city to calculate shipping and deliver print books to you; we don't ask for anything unnecessary. You can edit them anytime in settings.", "Kargoyu hesaplamak ve basılı kitapları size teslim etmek için gerçek ülkenize, ilinize ve şehrinize ihtiyacımız var; gereksiz hiçbir şey istemeyiz. Ayarlardan her zaman düzenleyebilirsiniz."],
  "أكمل منطقتك لتصلك طلباتك بلا تأخير": ["Complete your area so your orders reach you without delay", "Siparişlerinizin gecikmeden ulaşması için bölgenizi tamamlayın"],
  "العنوان": ["Address", "Adres"],
  "عنوان التوصيل": ["Delivery address", "Teslimat adresi"],
  "عنوان التوصيل:": ["Delivery address:", "Teslimat adresi:"],
  "العنوان التفصيلي (الحي، الشارع، أقرب معلم) *": ["Detailed address (district, street, nearest landmark) *", "Ayrıntılı adres (mahalle, sokak, en yakın işaret) *"],
  "اكتب العنوان التفصيلي (الحي، الشارع، أقرب معلم).": ["Write the detailed address (district, street, nearest landmark).", "Ayrıntılı adresi yazın (mahalle, sokak, en yakın işaret)."],
  "الحي، الشارع، رقم المبنى، وأقرب معلم...": ["District, street, building number, nearest landmark...", "Mahalle, sokak, bina numarası, en yakın işaret..."],
  "المدينة، الحي، الشارع، وأقرب معلم...": ["City, district, street, nearest landmark...", "Şehir, mahalle, sokak, en yakın işaret..."],
  "اسم المستلم": ["Recipient name", "Alıcı adı"],
  "اسم المستلم *": ["Recipient name *", "Alıcı adı *"],
  "الاسم الكامل للمستلم *": ["Recipient's full name *", "Alıcının tam adı *"],
  "اكتب اسم المستلم.": ["Write the recipient's name.", "Alıcının adını yazın."],
  "رقم التواصل": ["Contact number", "İletişim numarası"],
  "رقم الجوال": ["Mobile number", "Cep telefonu"],
  "رقم الجوال:": ["Mobile number:", "Cep telefonu:"],
  "رقم الجوال / واتساب *": ["Mobile / WhatsApp *", "Cep / WhatsApp *"],
  "رقم جوالك / واتساب *": ["Your mobile / WhatsApp *", "Cep telefonunuz / WhatsApp *"],
  "اكتب رقم جوال صحيحاً للمستلم.": ["Write a valid mobile number for the recipient.", "Alıcı için geçerli bir cep numarası yazın."],
  "يرجى إكمال الاسم ورقم الجوال الصحيح والعنوان التفصيلي.": ["Please complete the name, a valid mobile number and the detailed address.", "Lütfen adı, geçerli cep numarasını ve ayrıntılı adresi tamamlayın."],
  "ملاحظات للمندوب (اختياري)": ["Notes for the courier (optional)", "Kurye için notlar (isteğe bağlı)"],
  "الاتصال قبل الوصول...": ["Call before arriving...", "Varıştan önce arayın..."],
  "موقع التوصيل على الخريطة (اختياري)": ["Delivery location on the map (optional)", "Haritada teslimat konumu (isteğe bağlı)"],
  "الموقع على الخريطة:": ["Map location:", "Harita konumu:"],
  "الصق رابط الموقع هنا أو اضغط تحديد تلقائي...": ["Paste the location link here or tap auto-detect...", "Konum bağlantısını buraya yapıştırın veya otomatik algılaya dokunun..."],
  "الصق رابط الموقع أو اضغط تحديد موقعي...": ["Paste the location link or tap locate me...", "Konum bağlantısını yapıştırın veya konumumu bul'a dokunun..."],
  "تحديد موقعي الحالي": ["Detect my current location", "Mevcut konumumu bul"],
  "تحديد موقعي": ["Locate me", "Konumumu bul"],
  "بضغطة واحدة نلتقط إحداثياتك الحالية ونضيف رابط الخريطة.": ["With one tap we capture your current coordinates and add the map link.", "Tek dokunuşla mevcut koordinatlarınızı alıp harita bağlantısını ekleriz."],
  "جاري التقاط موقعك الحالي... اسمح بإذن الموقع إن طلبه الجهاز.": ["Capturing your current location... allow location permission if your device asks.", "Mevcut konumunuz alınıyor... cihaz isterse konum iznine izin verin."],
  "تم تحديد موقعك:": ["Your location was detected:", "Konumunuz bulundu:"],
  "تم التحديد": ["Detected", "Bulundu"],
  "جاري التحديد...": ["Detecting...", "Bulunuyor..."],
  "دقة تقريبية": ["Approximate accuracy", "Yaklaşık doğruluk"],
  "انتهت مهلة تحديد الموقع؛ تأكد من تشغيل GPS وحاول مجدداً أو الصق الرابط يدوياً.": ["Location timed out; make sure GPS is on and try again, or paste the link manually.", "Konum zaman aşımına uğradı; GPS'in açık olduğundan emin olup tekrar deneyin veya bağlantıyı elle yapıştırın."],
  "تعذر تحديد موقعك الحالي؛ تأكد من تشغيل GPS وحاول مجدداً أو الصق الرابط يدوياً.": ["Couldn't detect your current location; make sure GPS is on and try again, or paste the link manually.", "Mevcut konumunuz bulunamadı; GPS'in açık olduğundan emin olup tekrar deneyin veya bağlantıyı elle yapıştırın."],
  "رفضت إذن الموقع؛ اسمح بالموقع من إعدادات المتصفح أو الصق رابط الخريطة يدوياً.": ["You denied location permission; allow location in browser settings or paste the map link manually.", "Konum iznini reddettiniz; tarayıcı ayarlarından konuma izin verin veya harita bağlantısını elle yapıştırın."],
  "جهازك أو متصفحك لا يدعم تحديد الموقع؛ الصق رابط الخريطة يدوياً.": ["Your device or browser doesn't support location; paste the map link manually.", "Cihazınız veya tarayıcınız konumu desteklemiyor; harita bağlantısını elle yapıştırın."],
  "رابط الموقع لازم يكون رابط https صحيحاً، أو اتركه فارغاً.": ["The location link must be a valid https link, or leave it empty.", "Konum bağlantısı geçerli bir https bağlantısı olmalı veya boş bırakılmalıdır."],
  "رابط الموقع لازم يكون رابط https صحيح، أو سيبه فاضي.": ["The location link must be a valid https link, or leave it empty.", "Konum bağlantısı geçerli bir https bağlantısı olmalı veya boş bırakılmalıdır."],
  "فتح موقع التوصيل على خرائط جوجل": ["Open delivery location on Google Maps", "Teslimat konumunu Google Haritalar'da aç"],
  "عرض موقع التوصيل على خرائط جوجل": ["View delivery location on Google Maps", "Teslimat konumunu Google Haritalar'da gör"],
  "افتح الموقع على خرائط جوجل": ["Open location on Google Maps", "Konumu Google Haritalar'da aç"],
  "فتح الموقع على الخريطة": ["Open location on map", "Konumu haritada aç"],
  "عناوينك المحفوظة": ["Your saved addresses", "Kayıtlı adresleriniz"],
  "عناوين الشحن المحفوظة": ["Saved shipping addresses", "Kayıtlı kargo adresleri"],
  "عناويني": ["My addresses", "Adreslerim"],
  "لا عناوين محفوظة بعد": ["No saved addresses yet", "Henüz kayıtlı adres yok"],
  "محفوظة سحابياً في حسابك وحده، وتظهر لك في المتجر وتطبيق SAAD. الافتراضي يُعبَّأ تلقائياً عند الطلب.": ["Saved in the cloud in your account only, shown to you in the store and the SAAD app. The default is auto-filled at checkout.", "Yalnızca hesabınızda bulutta saklanır; mağazada ve SAAD uygulamasında size gösterilir. Varsayılan, ödeme sırasında otomatik doldurulur."],
  "سجّل دخولك لحفظ عناوين شحنك في حسابك واختيارها بسرعة عند كل طلب.": ["Sign in to save your shipping addresses in your account and pick them quickly at each order.", "Kargo adreslerinizi hesabınıza kaydetmek ve her siparişte hızlıca seçmek için giriş yapın."],
  "سجّل دخولك لحفظ عناوين شحنك في حسابك.": ["Sign in to save your shipping addresses in your account.", "Kargo adreslerinizi hesabınıza kaydetmek için giriş yapın."],
  "تعذر تحميل عناوينك المحفوظة؛ أكمل بيانات التوصيل يدوياً.": ["Couldn't load your saved addresses; complete delivery details manually.", "Kayıtlı adresleriniz yüklenemedi; teslimat bilgilerini elle tamamlayın."],
  "أضف عنوان منزلك أو عملك مرة واحدة، واختره بضغطة عند كل طلب.": ["Add your home or work address once, and pick it with one tap at each order.", "Ev veya iş adresinizi bir kez ekleyin, her siparişte tek dokunuşla seçin."],
  "إضافة عنوان شحن": ["Add shipping address", "Kargo adresi ekle"],
  "إضافة عنوان": ["Add address", "Adres ekle"],
  "عنوان جديد": ["New address", "Yeni adres"],
  "اكتب عنواناً جديداً لهذا الطلب.": ["Write a new address for this order.", "Bu sipariş için yeni bir adres yazın."],
  "اكتب بيانات توصيل مختلفة لهذا الطلب فقط، أو احفظها في حسابك بالخيار أسفل النموذج.": ["Write different delivery details for this order only, or save them to your account with the option below the form.", "Yalnızca bu sipariş için farklı teslimat bilgileri yazın veya formun altındaki seçenekle hesabınıza kaydedin."],
  "احفظ بيانات التوصيل هذه كعنوان جديد في حسابي لطلباتي القادمة": ["Save these delivery details as a new address in my account for future orders", "Bu teslimat bilgilerini gelecek siparişler için hesabıma yeni adres olarak kaydet"],
  "حفظ العنوان": ["Save address", "Adresi kaydet"],
  "حُفظ العنوان في حسابك.": ["Address saved to your account.", "Adres hesabınıza kaydedildi."],
  "حُفظ العنوان في حسابك لطلباتك القادمة.": ["Address saved to your account for future orders.", "Adres, gelecek siparişleriniz için hesabınıza kaydedildi."],
  "تعذر حفظ العنوان حالياً.": ["Couldn't save the address right now.", "Adres şu anda kaydedilemedi."],
  "تعديل العنوان المحفوظ": ["Edit saved address", "Kayıtlı adresi düzenle"],
  "حُفظ تعديل العنوان في حسابك.": ["Address edit saved to your account.", "Adres düzenlemesi hesabınıza kaydedildi."],
  "حذف العنوان": ["Delete address", "Adresi sil"],
  "حُذف العنوان من حسابك.": ["Address deleted from your account.", "Adres hesabınızdan silindi."],
  "تعذر حذف العنوان.": ["Couldn't delete the address.", "Adres silinemedi."],
  "تعذر العثور على هذا العنوان.": ["Couldn't find this address.", "Bu adres bulunamadı."],
  "تعذر العثور على هذا العنوان، حدّث الصفحة.": ["Couldn't find this address; refresh the page.", "Bu adres bulunamadı; sayfayı yenileyin."],
  "هل أنت متأكد من حذف عنوان «": ["Are you sure you want to delete the address “", "Şu adresi silmek istediğinizden emin misiniz: “"],
  "» نهائياً من حسابك؟": ["” permanently from your account?", "” hesabınızdan kalıcı olarak silinsin mi?"],
  "وهو الافتراضي حالياً، وسيصبح أقدم عنوان باقٍ هو الافتراضي.": ["It is currently the default; the oldest remaining address will become the default.", "Şu anda varsayılan odur; kalan en eski adres varsayılan olacak."],
  "اسم العنوان (المنزل، العمل...)": ["Address name (home, work...)", "Adres adı (ev, iş...)"],
  "المنزل": ["Home", "Ev"],
  "اجعله عنواني الافتراضي عند الطلب": ["Make it my default address at checkout", "Ödeme sırasında varsayılan adresim yap"],
  "(أول عنوان يُحفظ افتراضياً تلقائياً)": ["(the first saved address becomes default automatically)", "(kaydedilen ilk adres otomatik varsayılan olur)"],
  "تعيين افتراضي": ["Set as default", "Varsayılan yap"],
  "أصبح هذا عنوانك الافتراضي للطلبات.": ["This is now your default address for orders.", "Bu artık siparişler için varsayılan adresiniz."],
  "تعذر تعيين العنوان الافتراضي.": ["Couldn't set the default address.", "Varsayılan adres ayarlanamadı."],
  "جارٍ التعيين...": ["Setting...", "Ayarlanıyor..."],
  "طُبّق عنوان «": ["Address applied: “", "Adres uygulandı: “"],
  "عنواناً). احذف عنواناً قبل إضافة جديد.": ["addresses). Delete an address before adding a new one.", "adres). Yeni eklemeden önce bir adres silin."],
  /* ---- الدفع ---- */
  "طريقة الدفع": ["Payment method", "Ödeme yöntemi"],
  "الدفع عند الاستلام": ["Cash on delivery", "Kapıda ödeme"],
  "والدفع عند الاستلام": ["and cash on delivery", "ve kapıda ödeme"],
  "يُدفع عند الاستلام": ["Paid on delivery", "Teslimatta ödenir"],
  "الإجمالي عند الاستلام:": ["Total on delivery:", "Teslimatta toplam:"],
  "الإجمالي عند الاستلام": ["Total on delivery", "Teslimatta toplam"],
  "الإجمالي المستحق عند الاستلام:": ["Total due on delivery:", "Teslimatta ödenecek toplam:"],
  "تحويل مباشر": ["Direct transfer", "Doğrudan havale"],
  "تحويل بنكي": ["Bank transfer", "Banka havalesi"],
  "تحويل بنكي + إيصال": ["Bank transfer + receipt", "Banka havalesi + makbuz"],
  "وسيلة التحويل": ["Transfer method", "Havale yöntemi"],
  "وسيلة التحويل:": ["Transfer method:", "Havale yöntemi:"],
  "اختر وسيلة التحويل البنكي المناسبة لك *": ["Choose the bank transfer method that suits you *", "Size uygun banka havalesi yöntemini seçin *"],
  "انسخ البيانات وأتمّ التحويل من تطبيق بنكك المستفيد:": ["Copy the details and complete the transfer from your banking app:", "Bilgileri kopyalayıp bankacılık uygulamanızdan havaleyi tamamlayın:"],
  "انسخ البيانات وأتمّ التحويل من تطبيق بنكك": ["Copy the details and complete the transfer from your banking app", "Bilgileri kopyalayıp bankacılık uygulamanızdan havaleyi tamamlayın"],
  "تم نسخ البيانات! يمكنك لصقها في تطبيق البنك.": ["Details copied! You can paste them into your banking app.", "Bilgiler kopyalandı! Bankacılık uygulamanıza yapıştırabilirsiniz."],
  "تعذر النسخ التلقائي. انسخ البيانات يدوياً.": ["Automatic copy failed. Copy the details manually.", "Otomatik kopyalama başarısız. Bilgileri elle kopyalayın."],
  "بيانات التحويل غير متاحة حالياً؛ تواصل معنا عبر واتساب الدار أو راسلنا على info@safaqatkitabiya.com وسنرسلها إليك.": ["Transfer details are currently unavailable; contact us via the house WhatsApp or email info@safaqatkitabiya.com and we'll send them to you.", "Havale bilgileri şu anda mevcut değil; yayınevi WhatsApp'ından veya info@safaqatkitabiya.com adresinden bize ulaşın, size gönderelim."],
  "رقم الحساب:": ["Account number:", "Hesap numarası:"],
  "المبلغ المطلوب تحويله": ["Amount to transfer", "Havale edilecek tutar"],
  "صورة إيصال التحويل": ["Transfer receipt image", "Havale makbuzu görüntüsü"],
  "إيصال التحويل: مرفوع في الموقع وجاهز لمراجعتكم.": ["Transfer receipt: uploaded on the site and ready for your review.", "Havale makbuzu: siteye yüklendi ve incelemenize hazır."],
  "إيصال التحويل: لم يُرفع بعد، وأرجو إرشادي لإتمام التفعيل.": ["Transfer receipt: not uploaded yet; please guide me to complete activation.", "Havale makbuzu: henüz yüklenmedi; etkinleştirmeyi tamamlamak için lütfen yol gösterin."],
  "معاينة الإيصال": ["Receipt preview", "Makbuz önizlemesi"],
  "عرض الإيصال": ["View receipt", "Makbuzu gör"],
  "صورة الإيصال مرفوعة وجاهزة": ["Receipt image uploaded and ready", "Makbuz görüntüsü yüklendi ve hazır"],
  "يمكنك استبدالها أو معاينتها قبل الإرسال.": ["You can replace or preview it before sending.", "Göndermeden önce değiştirebilir veya önizleyebilirsiniz."],
  "جاري رفع الإيصال...": ["Uploading receipt...", "Makbuz yükleniyor..."],
  "جاري رفع الإيصال": ["Uploading receipt", "Makbuz yükleniyor"],
  "جاري رفع صورة الإيصال بأمان...": ["Securely uploading receipt image...", "Makbuz görüntüsü güvenle yükleniyor..."],
  "تم رفع الإيصال بنجاح، يمكنك إتمام الإصدار الآن.": ["Receipt uploaded successfully; you can complete issuance now.", "Makbuz başarıyla yüklendi; oluşturmayı şimdi tamamlayabilirsiniz."],
  "يرجى رفع صورة إيصال التحويل البنكي أولاً لإتمام الاشتراك.": ["Please upload the bank transfer receipt image first to complete the subscription.", "Aboneliği tamamlamak için lütfen önce banka havalesi makbuz görüntüsünü yükleyin."],
  "يرجى اختيار ملف صورة صالح لإيصال التحويل.": ["Please choose a valid image file for the transfer receipt.", "Lütfen havale makbuzu için geçerli bir görüntü dosyası seçin."],
  "انتظر ثانية حتى يكتمل رفع صورة الإيصال.": ["Wait a second until the receipt image upload completes.", "Makbuz görüntüsü yüklemesi tamamlanana kadar bir saniye bekleyin."],
  "الدفع الإلكتروني بحساب وبريد موثّق فقط.": ["Online payment requires a verified account and email only.", "Çevrimiçi ödeme yalnızca doğrulanmış hesap ve e-posta gerektirir."],
  "الدفع الإلكتروني بحساب وبريد موثّق ولإجمالي موجب فقط؛ اختر الدفع عند الاستلام أو راجع طلبك.": ["Online payment requires a verified account/email and a positive total; choose cash on delivery or review your order.", "Çevrimiçi ödeme doğrulanmış hesap/e-posta ve pozitif toplam gerektirir; kapıda ödemeyi seçin veya siparişinizi gözden geçirin."],
  "الدفع الإلكتروني بحساب وبريد موثّق ولإجمالي موجب فقط؛ اختر التحويل البنكي أو راجع الباقة.": ["Online payment requires a verified account/email and a positive total; choose bank transfer or review the plan.", "Çevrimiçi ödeme doğrulanmış hesap/e-posta ve pozitif toplam gerektirir; banka havalesini seçin veya paketi gözden geçirin."],
  "إكمال الدفع الإلكتروني": ["Complete online payment", "Çevrimiçi ödemeyi tamamla"],
  "تأكيد الدفع الإلكتروني": ["Confirm online payment", "Çevrimiçi ödemeyi onayla"],
  "نعم، متابعة للدفع": ["Yes, continue to payment", "Evet, ödemeye devam et"],
  "هل أنت متأكد من المتابعة لإتمام الدفع الإلكتروني؟": ["Are you sure you want to continue to complete online payment?", "Çevrimiçi ödemeyi tamamlamak için devam etmek istediğinizden emin misiniz?"],
  "هل أنت متأكد من المتابعة لإتمام الدفع الإلكتروني للطلب رقم": ["Are you sure you want to continue to complete online payment for order no.", "Şu numaralı sipariş için çevrimiçi ödemeyi tamamlamak istediğinizden emin misiniz:"],
  "هل أنت متأكد من المتابعة لإتمام الدفع الإلكتروني للاشتراك؟": ["Are you sure you want to continue to complete online payment for the subscription?", "Abonelik için çevrimiçi ödemeyi tamamlamak istediğinizden emin misiniz?"],
  "هل أنت متأكد من المتابعة للدفع الإلكتروني لتذكرة الاشتراك": ["Are you sure you want to continue to online payment for subscription ticket", "Şu abonelik bileti için çevrimiçi ödemeye devam etmek istediğinizden emin misiniz:"],
  "تعذر بدء الدفع الإلكتروني حالياً.": ["Couldn't start online payment right now.", "Çevrimiçi ödeme şu anda başlatılamadı."],
  "تعذر بدء الدفع الإلكتروني حالياً، طلبك محفوظ ويمكنك إكمال الدفع لاحقاً.": ["Couldn't start online payment right now; your order is saved and you can complete payment later.", "Çevrimiçi ödeme şu anda başlatılamadı; siparişiniz kaydedildi, ödemeyi sonra tamamlayabilirsiniz."],
  "تعذر تأكيد الدفع الإلكتروني؛ راجع حالة طلبك في «طلباتي».": ["Couldn't confirm online payment; check your order status in “My orders”.", "Çevrimiçi ödeme onaylanamadı; sipariş durumunuzu “Siparişlerim”den kontrol edin."],
  "جاري التحويل للدفع...": ["Redirecting to payment...", "Ödemeye yönlendiriliyor..."],
  "بانتظار الدفع الإلكتروني": ["Awaiting online payment", "Çevrimiçi ödeme bekleniyor"],
  "الدفع الإلكتروني يتم على صفحة PayPal الآمنة بعد اعتماد الطلب، ولن تُدخل بيانات بطاقتك هنا.": ["Online payment happens on PayPal's secure page after the order is approved; you won't enter card details here.", "Çevrimiçi ödeme, sipariş onaylandıktan sonra PayPal'ın güvenli sayfasında yapılır; kart bilgilerinizi burada girmezsiniz."],
  "الدفع الإلكتروني يتم على صفحة PayPal الآمنة بعد إصدار الفاتورة، بلا إيصال تحويل.": ["Online payment happens on PayPal's secure page after the invoice is issued, with no transfer receipt.", "Çevrimiçi ödeme, fatura oluşturulduktan sonra PayPal'ın güvenli sayfasında yapılır; havale makbuzu gerekmez."],
  "والدفع إلكترونياً عبر PayPal": ["and pay online via PayPal", "ve PayPal ile çevrimiçi ödeyin"],
  "دفع إلكتروني (PayPal)": ["Online payment (PayPal)", "Çevrimiçi ödeme (PayPal)"],
  "الدفع الإلكتروني (PayPal مقترحاً) بجانب الدفع عند الاستلام والتحويل البنكي": ["Online payment (PayPal suggested) alongside cash on delivery and bank transfer", "Kapıda ödeme ve banka havalesinin yanında çevrimiçi ödeme (PayPal önerilir)"],
  "المبلغ المطلوب دفعه إلكترونياً": ["Amount to pay online", "Çevrimiçi ödenecek tutar"],
  "الإجمالي للدفع الإلكتروني:": ["Total for online payment:", "Çevrimiçi ödeme toplamı:"],
  "بيانات تأكيد الدفع غير مكتملة.": ["Payment confirmation details are incomplete.", "Ödeme onay bilgileri eksik."],
  "طلب الدفع غير صالح.": ["Invalid payment request.", "Geçersiz ödeme isteği."],
  "عدت من PayPal لكن لا محاولة دفع محفوظة لهذا الرابط؛ أكمل الدفع من «طلباتي» إن لم يُوسم طلبك مدفوعاً.": ["You returned from PayPal but there's no saved payment attempt for this link; complete payment from “My orders” if your order isn't marked paid.", "PayPal'dan döndünüz ancak bu bağlantı için kayıtlı ödeme denemesi yok; siparişiniz ödendi olarak işaretli değilse ödemeyi “Siparişlerim”den tamamlayın."],
  "تم تأكيد دفعك الإلكتروني بنجاح، وفاتورتك في طريقها لبريدك المسجل.": ["Your online payment was confirmed; your invoice is on its way to your registered email.", "Çevrimiçi ödemeniz onaylandı; faturanız kayıtlı e-postanıza gönderiliyor."],
  "— رقم عملية PayPal:": ["— PayPal transaction no.:", "— PayPal işlem no.:"],
  "تعذر قراءة إعداد الدفع.": ["Couldn't read payment settings.", "Ödeme ayarları okunamadı."],
  "مدفوع": ["Paid", "Ödendi"],
  /* ---- الطلبات والفواتير ---- */
  "طلباتك وفواتيرك (": ["Your orders & invoices (", "Siparişleriniz ve faturalarınız ("],
  "لم تقم بأي طلب من المتجر حتى الآن.": ["You haven't placed any order from the store yet.", "Mağazadan henüz hiç sipariş vermediniz."],
  "لا طلبات في حسابك بعد. نبدأ من المكتبة؟": ["No orders in your account yet. Shall we start from the library?", "Hesabınızda henüz sipariş yok. Kütüphaneden başlayalım mı?"],
  "سجّل دخولك عشان تتابع طلباتك وفواتيرك لحظة بلحظة.": ["Sign in to track your orders and invoices moment by moment.", "Siparişlerinizi ve faturalarınızı anbean takip etmek için giriş yapın."],
  "تاريخ الطلب": ["Order date", "Sipariş tarihi"],
  "رقم الفاتورة": ["Invoice number", "Fatura numarası"],
  "رقم الفاتورة:": ["Invoice number:", "Fatura numarası:"],
  "رقم الفاتورة المرجعي": ["Reference invoice number", "Referans fatura numarası"],
  "نسخ رقم الفاتورة": ["Copy invoice number", "Fatura numarasını kopyala"],
  "تم نسخ رقم الفاتورة.": ["Invoice number copied.", "Fatura numarası kopyalandı."],
  "تعذر النسخ التلقائي. انسخ رقم الفاتورة يدوياً.": ["Automatic copy failed. Copy the invoice number manually.", "Otomatik kopyalama başarısız. Fatura numarasını elle kopyalayın."],
  "فاتورة": ["Invoice", "Fatura"],
  "فاتورتك": ["Your invoice", "Faturanız"],
  "هذه فاتورتك:": ["Here is your invoice:", "İşte faturanız:"],
  "فاتورتك الرسمية": ["Your official invoice", "Resmî faturanız"],
  "فاتورة عميل رسمية معتمدة": ["Approved official customer invoice", "Onaylı resmî müşteri faturası"],
  "فاتورة إلكترونية معتمدة": ["Approved electronic invoice", "Onaylı elektronik fatura"],
  "ختم / توقيع الدار": ["House stamp / signature", "Yayınevi kaşesi / imzası"],
  "ختم / توقيع الدار فاتورة إلكترونية معتمدة": ["House stamp / signature — approved electronic invoice", "Yayınevi kaşesi / imzası — onaylı elektronik fatura"],
  "فاتورة PDF": ["PDF invoice", "PDF fatura"],
  "حفظ الفاتورة الرسمية PDF": ["Save official invoice PDF", "Resmî fatura PDF'ini kaydet"],
  "حفظ فاتورة واتفاقية الاشتراك PDF": ["Save subscription invoice & agreement PDF", "Abonelik faturası ve sözleşmesi PDF'ini kaydet"],
  "جاهزة للطباعة": ["Ready to print", "Yazdırmaya hazır"],
  "جاري إصدار الفاتورة...": ["Issuing invoice...", "Fatura oluşturuluyor..."],
  "جاري تجهيز الفاتورة...": ["Preparing invoice...", "Fatura hazırlanıyor..."],
  "تم الإصدار": ["Issued", "Oluşturuldu"],
  "اعتماد وإصدار الفاتورة": ["Approve & issue invoice", "Onayla ve fatura oluştur"],
  "إلغاء اعتماد وإصدار الفاتورة": ["Cancel approval & invoice issuance", "Onayı ve fatura oluşturmayı iptal et"],
  "تأكيد إصدار فاتورة الاشتراك": ["Confirm subscription invoice issuance", "Abonelik faturası oluşturmayı onayla"],
  "إلغاء إصدار فاتورة الاشتراك": ["Cancel subscription invoice issuance", "Abonelik faturası oluşturmayı iptal et"],
  "هل أنت متأكد من إصدار الفاتورة بقيمة": ["Are you sure you want to issue the invoice worth", "Şu tutarda fatura oluşturmak istediğinizden emin misiniz:"],
  "نعم، أصدر الفاتورة": ["Yes, issue invoice", "Evet, faturayı oluştur"],
  "بيانات العميل": ["Customer details", "Müşteri bilgileri"],
  "عميلنا العزيز": ["Dear customer", "Değerli müşterimiz"],
  "الاسم:": ["Name:", "Ad:"],
  "البريد المسجل:": ["Registered email:", "Kayıtlı e-posta:"],
  "فاتورتي محفوظة في حسابي بالموقع، وأشكركم حسن تعاونكم. بانتظار تأكيدكم الكريم": ["My invoice is saved in my account on the site; thank you for your kind cooperation. Awaiting your confirmation.", "Faturam sitedeki hesabımda kayıtlı; nazik iş birliğiniz için teşekkür ederim. Onayınızı bekliyorum."],
  "تأكيد الطلب عبر واتساب": ["Confirm order via WhatsApp", "Siparişi WhatsApp ile onayla"],
  "تأكيد الطلب عبر واتساب لتسريع التجهيز": ["Confirm order via WhatsApp to speed up preparation", "Hazırlığı hızlandırmak için siparişi WhatsApp ile onayla"],
  "بانتظار تأكيد الطلب عبر واتساب": ["Awaiting order confirmation via WhatsApp", "Siparişin WhatsApp ile onayı bekleniyor"],
  "ولتسريع مراجعة طلبك وتجهيزه، يسعدنا أن تؤكّد الطلب عبر واتساب الدار؛ ستجد بيانات طلبك وفاتورتك جاهزة في الرسالة، ويكفي أن تضغط زر الإرسال.": ["To speed up reviewing and preparing your order, please confirm it via the house WhatsApp; your order and invoice details are ready in the message — just tap send.", "Siparişinizin incelenmesini ve hazırlanmasını hızlandırmak için lütfen yayınevi WhatsApp'ından onaylayın; sipariş ve fatura bilgileriniz mesajda hazır — gönder'e dokunmanız yeterli."],
  "إلغاء الطلب": ["Cancel order", "Siparişi iptal et"],
  "هل أنت متأكد من إلغاء هذا الطلب نهائياً؟": ["Are you sure you want to permanently cancel this order?", "Bu siparişi kalıcı olarak iptal etmek istediğinizden emin misiniz?"],
  "نعم، ألغِ الطلب": ["Yes, cancel order", "Evet, siparişi iptal et"],
  "تم إلغاء الطلب.": ["Order cancelled.", "Sipariş iptal edildi."],
  "تم الإلغاء": ["Cancelled", "İptal edildi"],
  "جارٍ الإلغاء...": ["Cancelling...", "İptal ediliyor..."],
  "جاري الإلغاء...": ["Cancelling...", "İptal ediliyor..."],
  "إعادة إضافة منتجات الطلب": ["Re-add order items", "Sipariş ürünlerini tekrar ekle"],
  "هل تريد إضافة منتجات الطلب (": ["Do you want to add the order items (", "Sipariş ürünlerini eklemek ister misiniz ("],
  "بنود) إلى السلة مجدداً؟": ["items) to the cart again?", "kalem) sepete tekrar eklensin mi?"],
  "تمت إعادة منتجات الطلب إلى السلة.": ["Order items were re-added to the cart.", "Sipariş ürünleri sepete tekrar eklendi."],
  "اطلبه تاني": ["Order it again", "Tekrar sipariş et"],
  "طلبك": ["Your order", "Siparişiniz"],
  "قيد المراجعة": ["Under review", "İnceleniyor"],
  "قيد الانتظار": ["Pending", "Bekliyor"],
  "قيد التجهيز": ["Being prepared", "Hazırlanıyor"],
  "جاري التجهيز...": ["Preparing...", "Hazırlanıyor..."],
  "جاري تجهيز وتغليف كتبك": ["Preparing and packing your books", "Kitaplarınız hazırlanıp paketleniyor"],
  "تم التجهيز": ["Prepared", "Hazırlandı"],
  "تجهيز": ["Preparation", "Hazırlık"],
  "تم الشحن": ["Shipped", "Kargoya verildi"],
  "خرج مع المندوب للتوصيل": ["Out for delivery with the courier", "Kurye ile teslimata çıktı"],
  "توصيل": ["Delivery", "Teslimat"],
  "تم التوصيل": ["Delivered", "Teslim edildi"],
  "تم التسليم بالسلامة": ["Delivered safely", "Güvenle teslim edildi"],
  "تسليم": ["Handover", "Teslim"],
  "استلام": ["Receipt", "Teslim alma"],
  "مكتمل": ["Completed", "Tamamlandı"],
  "ملغي": ["Cancelled", "İptal edildi"],
  "مؤكد": ["Confirmed", "Onaylandı"],
  "تم تأكيد طلبك": ["Your order was confirmed", "Siparişiniz onaylandı"],
  "يمكنكم متابعة حالة طلبكم من قسم «طلباتي» داخل حسابكم في المتجر، ولأي استفسار راسلونا على info@safaqatkitabiya.com.": ["You can track your order status from the “My orders” section in your store account; for any inquiry email us at info@safaqatkitabiya.com.", "Sipariş durumunuzu mağaza hesabınızdaki “Siparişlerim” bölümünden takip edebilirsiniz; her türlü soru için info@safaqatkitabiya.com adresine yazın."],
  "إن وصلك كتاب ورقي تالف أو مختلف عن طلبك، تواصل مع الدار فور الاستلام برقم الفاتورة وصور توضح الحالة، وستتحقق الإدارة وترد عليك بالحل المتاح. لا ترسل أي منتج قبل تأكيد الإدارة لعنوان الإرجاع وطريقته. التفاصيل في صفحة الإرجاع والاستبدال المرتبطة من تذييل المتجر.": ["If a print book arrives damaged or different from your order, contact the house immediately upon receipt with the invoice number and photos showing the condition; management will verify and reply with the available solution. Don't send any product before management confirms the return address and method. Details are on the returns page linked in the store footer.", "Basılı bir kitap hasarlı veya siparişinizden farklı ulaşırsa, fatura numarası ve durumu gösteren fotoğraflarla teslim alır almaz yayıneviyle iletişime geçin; yönetim doğrulayıp mevcut çözümü bildirecektir. Yönetim iade adresini ve yöntemini onaylamadan hiçbir ürün göndermeyin. Ayrıntılar, mağaza alt bilgisindeki iade sayfasındadır."],
  /* ---- الحساب والدخول ---- */
  "تسجيل الدخول": ["Sign in", "Giriş yap"],
  "تسجيل الدخول أو إنشاء حساب": ["Sign in or create an account", "Giriş yapın veya hesap oluşturun"],
  "المتابعة عبر حساب Google": ["Continue with Google", "Google ile devam et"],
  "دخول عبر Google": ["Sign in with Google", "Google ile giriş"],
  "سجّل دخولك بجوجل عشان تستفيد من كل المزايا السحابية.": ["Sign in with Google to enjoy all cloud features.", "Tüm bulut özelliklerinden yararlanmak için Google ile giriş yapın."],
  "سجّل دخولك بجوجل عشان تستفيد من كل المزايا السحابية": ["Sign in with Google to enjoy all cloud features", "Tüm bulut özelliklerinden yararlanmak için Google ile giriş yapın"],
  "أهلاً بك! تم تسجيل الدخول بنجاح.": ["Welcome! You signed in successfully.", "Hoş geldiniz! Başarıyla giriş yaptınız."],
  "تم الدخول": ["Signed in", "Giriş yapıldı"],
  "جاري الدخول...": ["Signing in...", "Giriş yapılıyor..."],
  "جاري فتح نافذة Google...": ["Opening Google window...", "Google penceresi açılıyor..."],
  "تعذر إتمام الدخول حالياً.": ["Couldn't complete sign-in right now.", "Giriş şu anda tamamlanamadı."],
  "تعذر الدخول حالياً.": ["Couldn't sign in right now.", "Şu anda giriş yapılamadı."],
  "تسجيل الخروج": ["Sign out", "Çıkış yap"],
  "هل أنت متأكد من تسجيل الخروج من حسابك؟": ["Are you sure you want to sign out of your account?", "Hesabınızdan çıkış yapmak istediğinizden emin misiniz?"],
  "نعم، خروج": ["Yes, sign out", "Evet, çıkış yap"],
  "تم تسجيل الخروج.": ["Signed out.", "Çıkış yapıldı."],
  "جاري الخروج...": ["Signing out...", "Çıkış yapılıyor..."],
  "جاري التسجيل...": ["Registering...", "Kaydediliyor..."],
  "أقسام الحساب": ["Account sections", "Hesap bölümleri"],
  "ملخص حسابك": ["Your account summary", "Hesap özetiniz"],
  "ملخص الحساب والخصم": ["Account & discount summary", "Hesap ve indirim özeti"],
  "إدارة سلتك، متابعة طلباتك لحظة بلحظة، مفضلتك، واشتراكك.": ["Manage your cart, track your orders moment by moment, your favorites and your subscription.", "Sepetinizi yönetin, siparişlerinizi anbean takip edin, favorileriniz ve aboneliğiniz."],
  "سجّل دخولك عشان أعرض لك بيانات حسابك بأمان.": ["Sign in so I can show your account details securely.", "Hesap bilgilerinizi güvenle gösterebilmem için giriş yapın."],
  "سجّل دخولك بحسابك عشان نطلع لك الفاتورة وتتابع توصيل طلبك لحظة بلحظة.": ["Sign in with your account so we can show your invoice and you can track your delivery moment by moment.", "Faturanızı gösterebilmemiz ve teslimatınızı anbean takip edebilmeniz için hesabınızla giriş yapın."],
  "اسمك الكامل *": ["Your full name *", "Tam adınız *"],
  "الاسم الرسمي (مُقفل من الإدارة)": ["Official name (locked by management)", "Resmî ad (yönetim tarafından kilitli)"],
  "الأستاذ/ة": ["Mr./Ms.", "Sayın"],
  "مستخدم": ["User", "Kullanıcı"],
  "تغيير الصورة الشخصية": ["Change profile picture", "Profil resmini değiştir"],
  "تغيير الصورة": ["Change picture", "Resmi değiştir"],
  "إضافة صورة": ["Add picture", "Resim ekle"],
  "صورة حسابي": ["My account picture", "Hesap resmim"],
  "صورة حسابي الموحدة": ["My unified account picture", "Birleşik hesap resmim"],
  "صورة واحدة لحسابك تنعكس فوراً في المتجر والكنترول والتطبيق والمساعد.": ["One picture for your account, reflected instantly in the store, control panel, app and assistant.", "Hesabınız için tek resim; mağazada, kontrol panelinde, uygulamada ve asistanda anında yansır."],
  "تم تحديث صورتك في كل المنصة": ["Your picture was updated across the platform", "Resminiz platform genelinde güncellendi"],
  "تعذر رفع الصورة": ["Couldn't upload the picture", "Resim yüklenemedi"],
  "تعذر رفع الصورة (": ["Couldn't upload the picture (", "Resim yüklenemedi ("],
  "حجم الصورة كبير جداً، يرجى اختيار صورة أقل من 8 ميجابايت.": ["The image is too large; please choose an image under 8 MB.", "Görüntü çok büyük; lütfen 8 MB'den küçük bir görüntü seçin."],
  "سجّل دخولك الأول عشان تقدر ترفع الصورة.": ["Sign in first so you can upload the picture.", "Resmi yükleyebilmek için önce giriş yapın."],
  "كتبي المفضلة (": ["My favorite books (", "Favori kitaplarım ("],
  "لم تُضف أي كتب إلى المفضلة بعد.": ["You haven't added any books to favorites yet.", "Henüz favorilere hiç kitap eklemediniz."],
  "حُفظت الإعدادات محلياً وتعذرت المزامنة مع السحابة.": ["Settings saved locally; cloud sync failed.", "Ayarlar yerel olarak kaydedildi; bulut senkronizasyonu başarısız."],
  "تم حفظ تفضيلات التحديثات.": ["Update preferences saved.", "Güncelleme tercihleri kaydedildi."],
  "تعذر حفظ التفضيلات، حاول مرة أخرى.": ["Couldn't save preferences; try again.", "Tercihler kaydedilemedi; tekrar deneyin."],
  "مشترك مميز": ["Premium subscriber", "Premium abone"],
  "صديق صفقات": ["Safaqat friend", "Safaqat dostu"],
  "عضويتك المميزة نشطة": ["Your premium membership is active", "Premium üyeliğiniz aktif"],
  "اشتراكك نشط": ["Your subscription is active", "Aboneliğiniz aktif"],
  "إدارة اشتراكك": ["Manage your subscription", "Aboneliğinizi yönetin"],
  "إدارة اشتراكي": ["Manage my subscription", "Aboneliğimi yönet"],
  "إدارة باقتك": ["Manage your plan", "Paketinizi yönetin"],
  "تفاصيل باقتك": ["Your plan details", "Paket ayrıntılarınız"],
  /* ---- الدعم الفني ---- */
  "تواصل مع الدعم الفني": ["Contact technical support", "Teknik destekle iletişime geçin"],
  "الدعم": ["Support", "Destek"],
  "تذكرة دعم": ["Support ticket", "Destek talebi"],
  "إرسال تذكرة الدعم": ["Send support ticket", "Destek talebi gönder"],
  "إرسال التذكرة": ["Send ticket", "Talebi gönder"],
  "نعم، أرسل التذكرة": ["Yes, send ticket", "Evet, talebi gönder"],
  "هل أنت متأكد من إرسال هذه الرسالة إلى فريق الدعم الفني؟": ["Are you sure you want to send this message to the technical support team?", "Bu mesajı teknik destek ekibine göndermek istediğinizden emin misiniz?"],
  "الموضوع *": ["Subject *", "Konu *"],
  "مثال: استفسار عن طلب أو اشتراك...": ["Example: inquiry about an order or subscription...", "Örnek: sipariş veya abonelik hakkında soru..."],
  "اشرح استفسارك أو مشكلتك بالتفصيل...": ["Explain your inquiry or problem in detail...", "Sorunuzu veya sorununuzu ayrıntılı açıklayın..."],
  "يرجى كتابة الموضوع والتفاصيل.": ["Please write the subject and details.", "Lütfen konuyu ve ayrıntıları yazın."],
  "تم استلام تذكرتك، وسنرد عليك قريباً.": ["Your ticket was received; we'll reply soon.", "Talebiniz alındı; yakında yanıt vereceğiz."],
  "لا توجد تذاكر دعم سابقة.": ["No previous support tickets.", "Önceki destek talebi yok."],
  "سجّل دخولك عشان تقدر تبعت تذكرة دعم فني وتتابع الرد.": ["Sign in so you can send a support ticket and follow the reply.", "Destek talebi gönderip yanıtı takip edebilmek için giriş yapın."],
  "نسخ رقم التذكرة": ["Copy ticket number", "Talep numarasını kopyala"],
  "تم نسخ رقم التذكرة.": ["Ticket number copied.", "Talep numarası kopyalandı."],
  "تعذر النسخ التلقائي. انسخ رقم التذكرة يدوياً.": ["Automatic copy failed. Copy the ticket number manually.", "Otomatik kopyalama başarısız. Talep numarasını elle kopyalayın."],
  "رد الدعم الفني:": ["Technical support reply:", "Teknik destek yanıtı:"],
  "ملاحظة الإدارة:": ["Management note:", "Yönetim notu:"],
  "تحديث الإدارة:": ["Management update:", "Yönetim güncellemesi:"],
  "مرفوض — راجع الملاحظة": ["Rejected — check the note", "Reddedildi — notu kontrol edin"],
  "نص الرد": ["Reply text", "Yanıt metni"],
  /* ---- الاشتراكات وتطبيق SAAD ---- */
  "تطبيق SAAD": ["SAAD app", "SAAD uygulaması"],
  "باقات SAAD": ["SAAD plans", "SAAD paketleri"],
  "صفحة هبوط تطبيق SAAD": ["SAAD app landing page", "SAAD uygulaması açılış sayfası"],
  "ليه لازم تثبّت تطبيق SAAD؟": ["Why should you install the SAAD app?", "SAAD uygulamasını neden yüklemelisiniz?"],
  "مكتبتك الكاملة في جيبك — اقرأ كتبك المفضلة والملفات المحلية واسمع أي بودكاست في العالم بكل سهولة.": ["Your whole library in your pocket — read your favorite books and local files and listen to any podcast in the world with ease.", "Tüm kütüphaneniz cebinizde — favori kitaplarınızı ve yerel dosyaları okuyun, dünyadaki her podcast'i kolayca dinleyin."],
  "تجربة قراءة عربية مريحة، بودكاست عالمي من غير تقطيع، ودفتر ملاحظاتك السحابي في مكان واحد.": ["A comfortable Arabic reading experience, global podcasts without interruptions, and your cloud notebook in one place.", "Rahat bir Arapça okuma deneyimi, kesintisiz küresel podcast'ler ve bulut not defteriniz tek yerde."],
  "قارئ محترف للكتب المحمية وملفات PDF من غير تقطيع حروف": ["A professional reader for protected books and PDF files without broken letters", "Korumalı kitaplar ve PDF dosyaları için harf bozulmadan profesyonel okuyucu"],
  "اسمع وحمّل أي بودكاست في العالم حتى لو النت ضعيف": ["Listen to and download any podcast in the world even on a weak connection", "Bağlantı zayıf olsa bile dünyadaki her podcast'i dinleyin ve indirin"],
  "ملفات شخصية للعائلة وملف آمن للأطفال مع مزامنة فورية": ["Personal profiles for the family and a safe kids profile with instant sync", "Aile için kişisel profiller ve anında senkronizasyonlu güvenli çocuk profili"],
  "روابط التحميل هتتوفر فور إطلاق التطبيق.": ["Download links will be available as soon as the app launches.", "İndirme bağlantıları uygulama yayınlanır yayınlanmaz hazır olacak."],
  "تثبيت من Google Play": ["Install from Google Play", "Google Play'den yükle"],
  "تثبيت من المتجر البديل": ["Install from the alternative store", "Alternatif mağazadan yükle"],
  "تحميل مباشر (APK)": ["Direct download (APK)", "Doğrudan indirme (APK)"],
  "اشترك الآن": ["Subscribe now", "Şimdi abone ol"],
  "اشترك": ["Subscribe", "Abone ol"],
  "اشترك في هذه الباقة": ["Subscribe to this plan", "Bu pakete abone ol"],
  "اشترك مباشرة من موقع": ["Subscribe directly from the", "Doğrudan şuradan abone olun:"],
  "الاشتراك": ["Subscription", "Abonelik"],
  "الاشتراك في": ["Subscribe to", "Abone ol:"],
  "اشتراكك": ["Your subscription", "Aboneliğiniz"],
  "اشتراكك:": ["Your subscription:", "Aboneliğiniz:"],
  "باقة اشتراك": ["Subscription plan", "Abonelik paketi"],
  "باقة تطبيق القراءة": ["Reading app plan", "Okuma uygulaması paketi"],
  "الباقة": ["Plan", "Paket"],
  "الباقة:": ["Plan:", "Paket:"],
  "الباقة والمدة": ["Plan & duration", "Paket ve süre"],
  "المدة": ["Duration", "Süre"],
  "صلاحية كاملة لمدة": ["Full access for", "Tam erişim süresi:"],
  "صالحة حتى": ["Valid until", "Geçerlilik:"],
  "— صالحة حتى": ["— valid until", "— geçerlilik:"],
  "يوماً، حتى": ["days, until", "gün, bitiş:"],
  "الأجهزة المسموحة": ["Allowed devices", "İzin verilen cihazlar"],
  "دخول متزامن على حتى": ["Simultaneous sign-in on up to", "Aynı anda giriş: en fazla"],
  "يوماً دخول متزامن على حتى": ["days, simultaneous sign-in on up to", "gün, aynı anda giriş: en fazla"],
  "تنزيل دون اتصال حتى": ["Offline download up to", "Çevrimdışı indirme: en fazla"],
  "كتاب في مكتبة التطبيق": ["books in the app library", "uygulama kütüphanesinde kitap"],
  "عضوية القراءة الرقمية": ["Digital reading membership", "Dijital okuma üyeliği"],
  "عضوية تطبيق «": ["Membership of the “", "Şu uygulamanın üyeliği: “"],
  "» الرقمية": ["” digital membership", "” dijital üyeliği"],
  "قراءة رقمية بلا حدود": ["Unlimited digital reading", "Sınırsız dijital okuma"],
  "بلا حدود": ["Unlimited", "Sınırsız"],
  "بلا حدود.": ["Unlimited.", "Sınırsız."],
  "عرض القراءة غير المحدودة": ["Unlimited reading offer", "Sınırsız okuma kampanyası"],
  "واستمتع بقراءة كل الكتب في تطبيق": ["and enjoy reading all books in the", "ve tüm kitapları şu uygulamada okuyun:"],
  "تقرأ كثيراً؟ وفّر مع تطبيق «": ["Read a lot? Save with the “", "Çok mu okuyorsunuz? Şu uygulamayla tasarruf edin: “"],
  "مركز الاشتراكات": ["Subscription center", "Abonelik merkezi"],
  "باقات الاشتراك المتاحة": ["Available subscription plans", "Mevcut abonelik paketleri"],
  "لا توجد باقات اشتراك متاحة حالياً، راجعنا قريباً.": ["No subscription plans available right now; check back soon.", "Şu anda abonelik paketi yok; yakında tekrar bakın."],
  "اكتشف باقات الاشتراك": ["Discover subscription plans", "Abonelik paketlerini keşfedin"],
  "استكشف باقات الاشتراك": ["Explore subscription plans", "Abonelik paketlerini keşfedin"],
  "استعرض باقات الاشتراك": ["Browse subscription plans", "Abonelik paketlerine göz atın"],
  "شوف باقات الاشتراك": ["See subscription plans", "Abonelik paketlerini görün"],
  "1. اختر باقتك": ["1. Choose your plan", "1. Paketinizi seçin"],
  "باقات مرنة بخصومات واضحة": ["Flexible plans with clear discounts", "Net indirimli esnek paketler"],
  "2. حوّل وارفع الإيصال": ["2. Transfer and upload the receipt", "2. Havale yapın ve makbuzu yükleyin"],
  "نسخ سريع للحساب ومعاينة فورية": ["Quick account copy and instant preview", "Hızlı hesap kopyalama ve anında önizleme"],
  "3. تفعيل موثّق وفاتورة PDF": ["3. Verified activation and PDF invoice", "3. Doğrulanmış etkinleştirme ve PDF fatura"],
  "يُفتح تلقائياً على بريدك في تطبيق «": ["opens automatically on your email in the “", "e-postanızla şu uygulamada otomatik açılır: “"],
  "شروط التفعيل: يُفعّل الاشتراك فور مراجعة إيصال التحويل البنكي (": ["Activation terms: the subscription is activated as soon as the bank transfer receipt is reviewed (", "Etkinleştirme şartları: abonelik, banka havalesi makbuzu incelenir incelenmez etkinleştirilir ("],
  "تُراحع الحوالة ويُفعَّل الاشتراك على الحساب (": ["The transfer is reviewed and the subscription activated on the account (", "Havale incelenir ve abonelik hesapta etkinleştirilir ("],
  "تُراجع الحوالة ويُفعَّل الاشتراك على الحساب (": ["The transfer is reviewed and the subscription activated on the account (", "Havale incelenir ve abonelik hesapta etkinleştirilir ("],
  "), ويصبح متاحاً تلقائياً عند تسجيل الدخول بنفس البريد المستفيد داخل تطبيق «": ["), and becomes available automatically when signing in with the same beneficiary email inside the “", "), ve aynı yararlanıcı e-postasıyla şu uygulamada giriş yapıldığında otomatik kullanılabilir olur: “"],
  "البريد المستفيد من التفعيل": ["Beneficiary email for activation", "Etkinleştirme için yararlanıcı e-postası"],
  "البريد المستفيد من التفعيل:": ["Beneficiary email for activation:", "Etkinleştirme için yararlanıcı e-postası:"],
  "بريد آخر (هدية أو حساب ثانٍ)": ["Another email (gift or second account)", "Başka bir e-posta (hediye veya ikinci hesap)"],
  "يرجى كتابة البريد الإلكتروني المستفيد بشكل صحيح.": ["Please write the beneficiary email correctly.", "Lütfen yararlanıcı e-postasını doğru yazın."],
  "الحساب المستفيد من تفعيل الاشتراك": ["Account benefiting from subscription activation", "Abonelik etkinleştirmesinden yararlanan hesap"],
  "الحساب المستفيد من تفعيل الاشتراك بريدي الحالي (": ["The account benefiting from activation is my current email (", "Etkinleştirmeden yararlanan hesap mevcut e-postam ("],
  "المستفيد:": ["Beneficiary:", "Yararlanıcı:"],
  "اسم المشترك": ["Subscriber name", "Abone adı"],
  "سعر الباقة (": ["Plan price (", "Paket fiyatı ("],
  "الأكثر اختياراً": ["Most chosen", "En çok seçilen"],
  "للمشترك الجديد": ["For new subscribers", "Yeni aboneler için"],
  "تجربة مجانية": ["Free trial", "Ücretsiz deneme"],
  "ابدأ التجربة المجانية": ["Start free trial", "Ücretsiz denemeyi başlat"],
  "بدء التجربة المجانية": ["Start free trial", "Ücretsiz denemeyi başlat"],
  "هل أنت متأكد من إرسال طلب تجربة مجانية لباقة «": ["Are you sure you want to send a free trial request for the plan “", "Şu paket için ücretsiz deneme isteği göndermek istediğinizden emin misiniz: “"],
  "وصل طلب تجربتك المجانية، تُفعّل بعد مراجعة سريعة من الدار.": ["Your free trial request was received; it will be activated after a quick review by the house.", "Ücretsiz deneme isteğiniz alındı; yayınevinin hızlı incelemesinden sonra etkinleştirilecek."],
  "سجّل دخولك لبدء التجربة المجانية.": ["Sign in to start the free trial.", "Ücretsiz denemeyi başlatmak için giriş yapın."],
  "تعذر إرسال طلب التجربة.": ["Couldn't send the trial request.", "Deneme isteği gönderilemedi."],
  "تجديد باقتي (يتراكم فوق المتبقي)": ["Renew my plan (stacks on remaining time)", "Paketimi yenile (kalan sürenin üstüne eklenir)"],
  "مدّد اشتراكك أو رقّي باقتك بكل سلاسة": ["Extend your subscription or upgrade your plan smoothly", "Aboneliğinizi uzatın veya paketinizi sorunsuz yükseltin"],
  "ترقية إلى هذه الباقة": ["Upgrade to this plan", "Bu pakete yükselt"],
  "إلغاء التجديد التلقائي": ["Cancel auto-renewal", "Otomatik yenilemeyi iptal et"],
  "هل أنت متأكد من إلغاء التجديد التلقائي؟ سيبقى اشتراكك فعالاً حتى نهاية فترته الحالية.": ["Are you sure you want to cancel auto-renewal? Your subscription stays active until the end of its current period.", "Otomatik yenilemeyi iptal etmek istediğinizden emin misiniz? Aboneliğiniz mevcut döneminin sonuna kadar aktif kalır."],
  "نعم، إلغاء التجديد": ["Yes, cancel renewal", "Evet, yenilemeyi iptal et"],
  "وصل طلب إلغاء التجديد؛ يبقى اشتراكك فعالاً حتى نهاية فترته.": ["Renewal cancellation received; your subscription stays active until its period ends.", "Yenileme iptali alındı; aboneliğiniz dönemi bitene kadar aktif kalır."],
  "سيُلغى عند نهاية الفترة": ["Will cancel at period end", "Dönem sonunda iptal edilecek"],
  "فترة سماح": ["Grace period", "Ek süre"],
  "بعد الانتهاء": ["After expiry", "Süre dolduktan sonra"],
  "تم تأكيد طلب اشتراكك وإصدار فاتورتك بنجاح": ["Your subscription order was confirmed and invoice issued", "Abonelik siparişiniz onaylandı ve faturanız oluşturuldu"],
  "حُفظ طلب اشتراكك بانتظار الدفع؛ أكمل الدفع الإلكتروني من طلبات اشتراكك أسفل الصفحة.": ["Your subscription order is saved awaiting payment; complete online payment from your subscription orders below.", "Abonelik siparişiniz ödeme bekliyor; çevrimiçi ödemeyi aşağıdaki abonelik siparişlerinizden tamamlayın."],
  "طلبات اشتراكك": ["Your subscription orders", "Abonelik siparişleriniz"],
  "متابعة طلبات اشتراكك (": ["Track your subscription orders (", "Abonelik siparişlerinizi takip edin ("],
  "رقم فاتورة الاشتراك:": ["Subscription invoice number:", "Abonelik fatura numarası:"],
  "نسخ رقم تذكرة الاشتراك": ["Copy subscription ticket number", "Abonelik bilet numarasını kopyala"],
  "تم نسخ رقم تذكرة الاشتراك.": ["Subscription ticket number copied.", "Abonelik bilet numarası kopyalandı."],
  "وثيقة وفاتورة اشتراك رقمي — تطبيق": ["Digital subscription document & invoice — app", "Dijital abonelik belgesi ve faturası — uygulama"],
  "تأكيد الاشتراك عبر واتساب لتسريع التفعيل": ["Confirm subscription via WhatsApp to speed up activation", "Etkinleştirmeyi hızlandırmak için aboneliği WhatsApp ile onayla"],
  "ولتسريع مراجعة الحوالة وتفعيل اشتراكك، يسعدنا أن تؤكّد الطلب عبر واتساب الدار؛ ستجد بيانات اشتراكك وفاتورتك جاهزة في الرسالة، ويكفي أن تضغط زر الإرسال.": ["To speed up reviewing the transfer and activating your subscription, please confirm via the house WhatsApp; your subscription and invoice details are ready in the message — just tap send.", "Havalenin incelenmesini ve aboneliğinizin etkinleştirilmesini hızlandırmak için lütfen yayınevi WhatsApp'ından onaylayın; abonelik ve fatura bilgileriniz mesajda hazır — gönder'e dokunmanız yeterli."],
  "الاشتراك المباشر عبر الموقع متوقف مؤقتاً حالياً.": ["Direct subscription via the website is temporarily paused.", "Web sitesi üzerinden doğrudan abonelik geçici olarak duraklatıldı."],
  "الاشتراك بحساب وبريد موثّق فقط. سجّل دخولك ووثّق بريدك ثم حاول مجدداً.": ["Subscription requires a verified account and email. Sign in, verify your email, then try again.", "Abonelik doğrulanmış hesap ve e-posta gerektirir. Giriş yapın, e-postanızı doğrulayın ve tekrar deneyin."],
  "وثّق بريدك الإلكتروني أولاً لإتمام الاشتراك، ثم حاول مجدداً.": ["Verify your email first to complete the subscription, then try again.", "Aboneliği tamamlamak için önce e-postanızı doğrulayın, sonra tekrar deneyin."],
  "سجّل دخولك الأول بجوجل عشان نربط اشتراكك بحسابك وتقدر تتابع تفعيله.": ["Sign in with Google first so we can link your subscription to your account and you can track its activation.", "Aboneliğinizi hesabınıza bağlayabilmemiz ve etkinleştirmesini takip edebilmeniz için önce Google ile giriş yapın."],
  "مراجعة الحوالة": ["Transfer review", "Havale incelemesi"],
  "جاري مراجعة الإيصال والتفعيل": ["Reviewing receipt and activating", "Makbuz inceleniyor ve etkinleştiriliyor"],
  "التفعيل الفوري": ["Instant activation", "Anında etkinleştirme"],
  "تم التفعيل بنجاح": ["Activated successfully", "Başarıyla etkinleştirildi"],
  "هل أنت متأكد من طلب باقة «": ["Are you sure you want to order the plan “", "Şu paketi sipariş etmek istediğinizden emin misiniz: “"],
  "إصدار فاتورة الاشتراك": ["Issue subscription invoice", "Abonelik faturası oluştur"],
  /* ---- العروض والباكجات ---- */
  "باكج كتب": ["Book bundle", "Kitap paketi"],
  "باكج مجمع": ["Combined bundle", "Birleşik paket"],
  "باكج مجمع:": ["Combined bundle:", "Birleşik paket:"],
  "باكج مجمع (": ["Combined bundle (", "Birleşik paket ("],
  "باكج مشترك": ["Shared bundle", "Ortak paket"],
  "باكج خاص": ["Special bundle", "Özel paket"],
  "باكج عرض موفّر": ["Money-saving offer bundle", "Tasarruflu kampanya paketi"],
  "باكج كتب مقترح": ["Suggested book bundle", "Önerilen kitap paketi"],
  "باكج يضم": ["Bundle including", "İçeren paket:"],
  "باكج كتب من": ["Book bundle from", "Şuradan kitap paketi:"],
  "باكج كتب:": ["Book bundle:", "Kitap paketi:"],
  "باكج «": ["Bundle “", "Paket “"],
  "باكجات وعروض": ["Bundles & offers", "Paketler ve kampanyalar"],
  "باكجات التوفير (": ["Savings bundles (", "Tasarruf paketleri ("],
  "مجموعات موفّرة": ["Money-saving sets", "Tasarruflu setler"],
  "أقوى عروض الباكجات والخصومات الحصرية من": ["The strongest bundle offers and exclusive discounts from", "En güçlü paket kampanyaları ve özel indirimler:"],
  "مفيش باكجات حالياً — ترقّب عروضنا الحلوة قريب.": ["No bundles right now — watch for our lovely offers soon.", "Şu anda paket yok — güzel kampanyalarımızı yakında bekleyin."],
  "شوف العروض والباكجات": ["See offers & bundles", "Kampanyaları ve paketleri görün"],
  "تفاصيل الباكج": ["Bundle details", "Paket ayrıntıları"],
  "مشاركة الباكج أو نسخ رابطه": ["Share bundle or copy its link", "Paketi paylaş veya bağlantısını kopyala"],
  "تم نسخ رابط الباكج، تقدر تشاركه دلوقتي.": ["Bundle link copied — you can share it now.", "Paket bağlantısı kopyalandı — şimdi paylaşabilirsiniz."],
  "تعذّر نسخ رابط الباكج تلقائياً.": ["Couldn't copy the bundle link automatically.", "Paket bağlantısı otomatik kopyalanamadı."],
  "افتح الباكج في SAAD": ["Open bundle in SAAD", "Paketi SAAD'da aç"],
  "افتح الباقة في تطبيق SAAD": ["Open plan in the SAAD app", "Paketi SAAD uygulamasında açın"],
  "الباكج ده مش متاح حالياً — ممكن يكون اتشال أو رابطه اتغيّر.": ["This bundle isn't available right now — it may have been removed or its link changed.", "Bu paket şu anda mevcut değil — kaldırılmış veya bağlantısı değişmiş olabilir."],
  "الباكج ده مش متاح للشراء الورقي حالياً.": ["This bundle isn't available for print purchase right now.", "Bu paket şu anda basılı olarak satın alınamıyor."],
  "هذا الباكج غير متاح للشراء حالياً.": ["This bundle is not available for purchase right now.", "Bu paket şu anda satın alınamıyor."],
  "بعض كتب الباكج لم تعد متاحة، والمعروض هو المتاح منها حالياً.": ["Some bundle books are no longer available; what's shown is what's currently available.", "Paketteki bazı kitaplar artık mevcut değil; gösterilenler şu anda mevcut olanlardır."],
  "الإجمالي من غير خصم، كل كتاب بسعره": ["Total without discount, each book at its price", "İndirimsiz toplam, her kitap kendi fiyatıyla"],
  "كل كتاب بسعره، من غير خصم": ["Each book at its price, no discount", "Her kitap kendi fiyatıyla, indirimsiz"],
  "كتب) كل كتاب بسعره، من غير خصم": ["books) each at its price, no discount", "kitap) her biri kendi fiyatıyla, indirimsiz"],
  "حذف الباكج كاملاً": ["Delete the whole bundle", "Paketin tamamını sil"],
  "إزالة الباكج كاملاً": ["Remove the whole bundle", "Paketin tamamını kaldır"],
  "هل أنت متأكد من إزالة الباكج المجمع (": ["Are you sure you want to remove the combined bundle (", "Birleşik paketi kaldırmak istediğinizden emin misiniz ("],
  "نعم، إزالة الباكج": ["Yes, remove bundle", "Evet, paketi kaldır"],
  "تمت إزالة الباكج كاملاً من السلة.": ["The whole bundle was removed from the cart.", "Paketin tamamı sepetten kaldırıldı."],
  "من الباكج في السلة، و«": ["from the bundle in the cart, and “", "sepetteki paketten ve “"],
  "وصلت لأقصى كمية متاحة من باكج «": ["You've reached the maximum available quantity of the bundle “", "Şu paket için en yüksek adede ulaştınız: “"],
  "حطّهم في السلة": ["Put them in the cart", "Sepete koy"],
  "بنجحطهم في السلة...": ["Adding them to the cart...", "Sepete ekleniyor..."],
  "بنحطهم في السلة...": ["Adding them to the cart...", "Sepete ekleniyor..."],
  "الباكج كله بقى في سلتك، كل كتاب بسعره ومن غير خصم.": ["The whole bundle is now in your cart, each book at its price with no discount.", "Paketin tamamı artık sepetinizde, her kitap kendi fiyatıyla ve indirimsiz."],
  "إيه رأيك تاخدهم مع بعض؟": ["How about taking them together?", "Hepsini birlikte almaya ne dersiniz?"],
  "تمت إضافة باكج «": ["Bundle added: “", "Paket eklendi: “"],
  "عروض موسمية": ["Seasonal offers", "Mevsimsel kampanyalar"],
  "عرض باكج": ["Bundle offer", "Paket kampanyası"],
  /* ---- الفعاليات والتعاقدات والتوزيع ---- */
  "أحدث معارض الكتاب والندوات والمسابقات الأدبية في": ["The latest book fairs, seminars and literary competitions at", "En yeni kitap fuarları, seminerler ve edebiyat yarışmaları:"],
  "معارض الكتاب": ["Book fairs", "Kitap fuarları"],
  "المسابقات": ["Competitions", "Yarışmalar"],
  "تصنيف الفعاليات": ["Event categories", "Etkinlik kategorileri"],
  "مفيش فعاليات في القسم ده حالياً.": ["No events in this section right now.", "Bu bölümde şu anda etkinlik yok."],
  "فعالية": ["Event", "Etkinlik"],
  "رقم الجناح": ["Booth number", "Stant numarası"],
  "المكان": ["Venue", "Mekan"],
  "تبويبة تعاقدات الدار داخل الفعاليات": ["House contracts tab inside events", "Etkinlikler içinde yayınevi sözleşmeleri sekmesi"],
  "أحدث تعاقدات الدار": ["Latest house contracts", "En yeni yayınevi sözleşmeleri"],
  "أحدث تعاقدات": ["Latest contracts", "En yeni sözleşmeler"],
  "تعاقد كتاب جديد": ["New book contract", "Yeni kitap sözleşmesi"],
  "انضمام مؤلف": ["Author joining", "Yazar katılımı"],
  "تجديد تعاقد": ["Contract renewal", "Sözleşme yenileme"],
  "تعاقد": ["Contract", "Sözleşme"],
  "تعاقدات": ["Contracts", "Sözleşmeler"],
  "أعمال متعاقد عليها": ["Contracted works", "Sözleşmeli eserler"],
  "مرتبط بهذا التعاقد": ["Related to this contract", "Bu sözleşmeyle ilgili"],
  "اقرأ إعلان التعاقد كاملاً": ["Read the full contract announcement", "Sözleşme duyurusunun tamamını okuyun"],
  "شارك الإعلان": ["Share announcement", "Duyuruyu paylaş"],
  "اتنسخ رابط إعلان التعاقد.": ["Contract announcement link copied.", "Sözleşme duyurusu bağlantısı kopyalandı."],
  "تعذر مشاركة أو نسخ رابط التعاقد تلقائياً.": ["Couldn't share or copy the contract link automatically.", "Sözleşme bağlantısı otomatik paylaşılamadı veya kopyalanamadı."],
  "لسّه ما أعلنّاش عن تعاقدات جديدة — ترقّب إعلانات الدار قريباً.": ["We haven't announced new contracts yet — watch for house announcements soon.", "Henüz yeni sözleşme duyurmadık — yayınevi duyurularını yakında bekleyin."],
  "ملقيناش إعلان التعاقد ده.": ["We couldn't find this contract announcement.", "Bu sözleşme duyurusunu bulamadık."],
  "تعاقد غير موجود": ["Contract not found", "Sözleşme bulunamadı"],
  "مع المؤلفين وإصداراتها القادمة.": ["with the authors and its upcoming releases.", "yazarlarla ve yaklaşan yayınlarıyla."],
  "فين تلاقي كتبنا على أرض الواقع؟": ["Where can you find our books in real life?", "Kitaplarımızı gerçek hayatta nerede bulabilirsiniz?"],
  "اعرف فين تلاقي كتب": ["Find out where to find the books of", "Kitaplarını nerede bulacağınızı öğrenin:"],
  "تعرّف على أقرب مكتبة وموزّع معتمد في مدينتك مع موقعهم على الخريطة.": ["Find the nearest bookstore and authorized distributor in your city with their map location.", "Şehrinizdeki en yakın kitapçıyı ve yetkili dağıtımcıyı harita konumlarıyla bulun."],
  "قريباً هنضيف نقاط التوزيع والمكتبات المعتمدة في مدينتك، وتقدر دايماً تطلب مباشرة من متجرنا ونوصّلك لحد الباب.": ["Soon we'll add distribution points and authorized bookstores in your city; you can always order directly from our store and we'll deliver to your door.", "Yakında şehrinizdeki dağıtım noktalarını ve yetkili kitapçıları ekleyeceğiz; her zaman mağazamızdan doğrudan sipariş verebilirsiniz, kapınıza teslim ederiz."],
  "في المكتبات ونقاط التوزيع المعتمدة في بلدك.": ["In authorized bookstores and distribution points in your country.", "Ülkenizdeki yetkili kitapçılarda ve dağıtım noktalarında."],
  "مكتبة توزيع": ["Distribution bookstore", "Dağıtım kitapçısı"],
  "نقطة توزيع •": ["Distribution point •", "Dağıtım noktası •"],
  "شوف نقاط التوزيع": ["See distribution points", "Dağıtım noktalarını görün"],
  "نسخ رقم المكتبة": ["Copy bookstore number", "Kitapçı numarasını kopyala"],
  "تم نسخ رقم المكتبة.": ["Bookstore number copied.", "Kitapçı numarası kopyalandı."],
  "تعذر النسخ التلقائي. انسخ رقم المكتبة يدوياً.": ["Automatic copy failed. Copy the bookstore number manually.", "Otomatik kopyalama başarısız. Kitapçı numarasını elle kopyalayın."],
  /* ---- المساعد ---- */
  "المساعد": ["Assistant", "Asistan"],
  "محادثة المساعد": ["Assistant chat", "Asistan sohbeti"],
  "محادثة المساعد —": ["Assistant chat —", "Asistan sohbeti —"],
  "إعدادات المساعد الشخصي": ["Personal assistant settings", "Kişisel asistan ayarları"],
  "اختيار شخصية المساعد": ["Choose assistant persona", "Asistan kişiliğini seçin"],
  "المساعدة مي/راوي (صورة في الشريط ومحادثة داخل الموقع، تنفيذ مباشر داخل المتجر)": ["Assistant Mai/Rawi (dock picture and in-site chat, direct actions inside the store)", "Asistan Mai/Rawi (şerit resmi ve site içi sohbet, mağaza içinde doğrudan işlemler)"],
  "المساعد ظاهر الآن: صورته في الشريط السفلي تفتح محادثته.": ["The assistant is now visible: its picture in the bottom dock opens its chat.", "Asistan artık görünür: alt şeritteki resmi sohbetini açar."],
  "تم إخفاء المساعد كلياً. أعد إظهاره من هنا متى شئت.": ["The assistant was fully hidden. Show it again from here anytime.", "Asistan tamamen gizlendi. Buradan her zaman tekrar gösterin."],
  "المساعد في المتجر": ["Assistant in the store", "Mağazada asistan"],
  "المساعد في التطبيق": ["Assistant in the app", "Uygulamada asistan"],
  "المساعد في الهبوط": ["Assistant on the landing page", "Açılış sayfasında asistan"],
  "المساعد للعامة": ["Assistant for the public", "Herkes için asistan"],
  "المساعد للحسابات": ["Assistant for accounts", "Hesaplar için asistan"],
  "المساعد للمؤلفين": ["Assistant for authors", "Yazarlar için asistan"],
  "المساعد للموظفين": ["Assistant for staff", "Personel için asistan"],
  "تنفيذ داخل الموقع بطلب المستخدم وموافقة كل إجراء حساس": ["In-site actions at the user's request, with approval for every sensitive action", "Kullanıcının isteğiyle site içi işlemler, her hassas işlem için onay ile"],
  "مي": ["Mai", "Mai"],
  "راوي": ["Rawi", "Rawi"],
  "مساعدة القراءة والكتب": ["Reading & books assistant", "Okuma ve kitap asistanı"],
  "راوي ومستشار الكتب": ["Narrator & book advisor", "Anlatıcı ve kitap danışmanı"],
  "متاحة لمساعدتك": ["Available to help you", "Size yardım etmeye hazır"],
  "جاهز لمساعدتك": ["Ready to help you", "Size yardım etmeye hazır"],
  "ترحّب بك في الدار": ["Welcomes you to the house", "Sizi yayınevinde karşılıyor"],
  "يرحّب بك في الدار": ["Welcomes you to the house", "Sizi yayınevinde karşılıyor"],
  "تبحث وتفكّر لك...": ["Searching and thinking for you...", "Sizin için arıyor ve düşünüyor..."],
  "يبحث ويفكّر لك...": ["Searching and thinking for you...", "Sizin için arıyor ve düşünüyor..."],
  "تكتب ردّها الآن...": ["Typing her reply now...", "Yanıtını şimdi yazıyor..."],
  "يكتب ردّه الآن...": ["Typing his reply now...", "Yanıtını şimdi yazıyor..."],
  "أهلاً بيك في دار صفقات كتابية! أنا مي، تحب أرشّحلك كتاب حلو النهارده ولا نتابع طلبك؟": ["Welcome to Safaqat Kitabiya! I'm Mai — shall I recommend a lovely book today, or shall we follow up on your order?", "Safaqat Kitabiya'ya hoş geldiniz! Ben Mai — bugün güzel bir kitap önereyim mi, yoksa siparişinizi mi takip edelim?"],
  "حيّاك الله في دار صفقات كتابية! أنا راوي، وش تدوّر عليه اليوم وأدلّك على أقرب رفّ يناسب ذوقك؟": ["Welcome to Safaqat Kitabiya! I'm Rawi — what are you looking for today? I'll point you to the nearest shelf for your taste.", "Safaqat Kitabiya'ya hoş geldiniz! Ben Rawi — bugün ne arıyorsunuz? Sizi zevkinize en yakın rafa yönlendireyim."],
  "مساعدتك الأدبية في دار صفقات كتابية — ترشدك بين الروايات والإصدارات والباكجات، وتساعدك في الوصول لاشتراكك وتطبيق SAAD بكل سلاسة.": ["Your literary assistant at Safaqat Kitabiya — guiding you among novels, releases and bundles, and helping you reach your subscription and the SAAD app smoothly.", "Safaqat Kitabiya'daki edebî asistanınız — romanlar, yayınlar ve paketler arasında size yol gösterir, aboneliğinize ve SAAD uygulamasına sorunsuz ulaşmanıza yardım eder."],
  "راوٍ وقارئ شغوف بإصدارات دار صفقات كتابية — يساعدك في استكشاف المؤلفين والعروض، والوصول السريع لتطبيق SAAD وسلتك.": ["A narrator and passionate reader of Safaqat Kitabiya releases — helping you explore authors and offers, and quickly reach the SAAD app and your cart.", "Safaqat Kitabiya yayınlarının anlatıcısı ve tutkulu okuru — yazarları ve kampanyaları keşfetmenize, SAAD uygulamasına ve sepetinize hızlıca ulaşmanıza yardım eder."],
  "أهلاً بيك، معاك مي دلوقتي! نكمّل من حيث وقفنا؟": ["Hi, Mai is with you now! Shall we continue where we left off?", "Merhaba, Mai şimdi sizinle! Kaldığımız yerden devam edelim mi?"],
  "حيّاك، معاك راوي الحين! جاهز نكمّل جولتنا بين الكتب.": ["Hello, Rawi is with you now! Ready to continue our tour among the books.", "Merhaba, Rawi şimdi sizinle! Kitaplar arasındaki turumuza devam etmeye hazırız."],
  "رشّح لي كتاباً": ["Recommend me a book", "Bana bir kitap öner"],
  "رشّح لي كتاباً مميزاً من المتجر": ["Recommend me a distinctive book from the store", "Mağazadan seçkin bir kitap öner"],
  "كيف أشترك في تطبيق SAAD؟": ["How do I subscribe to the SAAD app?", "SAAD uygulamasına nasıl abone olurum?"],
  "ما هي العروض والباكجات المتاحة؟": ["What offers and bundles are available?", "Hangi kampanyalar ve paketler var?"],
  "اعرض لي حالة سلتي": ["Show me my cart status", "Sepetimin durumunu göster"],
  "المساعد متاح لأصحاب الحسابات المسجلة فقط. سجّل دخولك أو أنشئ حسابك عشان تتحدث مع مي أو راوي وتستفيد من مساعدتك الشخصية.": ["The assistant is available to registered account holders only. Sign in or create your account to chat with Mai or Rawi and enjoy your personal assistant.", "Asistan yalnızca kayıtlı hesap sahiplerine açıktır. Mai veya Rawi ile sohbet etmek ve kişisel asistanınızdan yararlanmak için giriş yapın veya hesabınızı oluşturun."],
  "المساعد متاح لأصحاب الحسابات المسجلة فقط. سجّل دخولك أولاً.": ["The assistant is available to registered account holders only. Sign in first.", "Asistan yalnızca kayıtlı hesap sahiplerine açıktır. Önce giriş yapın."],
  "المساعد متاح لأصحاب الحسابات المسجلة فقط. سجّل دخولك أو أنشئ حسابك عشان تختار مساعدك (مي أو راوي) وتتحدث معه.": ["The assistant is available to registered account holders only. Sign in or create your account to choose your assistant (Mai or Rawi) and chat with them.", "Asistan yalnızca kayıtlı hesap sahiplerine açıktır. Asistanınızı (Mai veya Rawi) seçip sohbet etmek için giriş yapın veya hesabınızı oluşturun."],
  "قبل أول تنفيذ أحتاج إذنك الصريح: سأنفّذ داخل الموقع فقط ما تطلبه أنت، وكل إجراء حساس (مثل الإضافة للسلة أو عرض بياناتك) بتأكيد منك أولاً، وبياناتك لك وحدك ولا أصل لأي بيانات حساسة. سيُسجَّل إذنك في سجلاتنا": ["Before the first action I need your explicit permission: I'll only do inside the site what you ask, every sensitive action (like adding to cart or showing your data) needs your confirmation first, your data is yours alone and I don't access any sensitive data. Your permission will be recorded in our logs", "İlk işlemden önce açık izninize ihtiyacım var: site içinde yalnızca istediğinizi yaparım, her hassas işlem (sepete ekleme veya verilerinizi gösterme gibi) önce onayınızı gerektirir, verileriniz yalnızca sizindir ve hassas verilere erişmem. İzniniz kayıtlarımızda saklanacak"],
  "شكراً لثقتك، سجّلت إذنك. أنفّذ طلبك الآن.": ["Thank you for your trust; your permission is recorded. Executing your request now.", "Güveniniz için teşekkürler; izniniz kaydedildi. İsteğinizi şimdi yerine getiriyorum."],
  "تمام، لن أنفّذ شيئاً. أنا هنا متى احتجتني.": ["OK, I won't do anything. I'm here whenever you need me.", "Tamam, hiçbir şey yapmayacağım. İhtiyacınız olduğunda buradayım."],
  "أنفّذ هذا الإجراء الآن؟": ["Shall I do this action now?", "Bu işlemi şimdi yapayım mı?"],
  "أنا هنا معك في المحادثة نفسها، تفضّل اسألني عمّا تحتاجه.": ["I'm here with you in this very chat; please ask me whatever you need.", "Bu sohbetin içinde sizinleyim; ihtiyacınız olanı sorun."],
  "فتح المحادثة صفحة كاملة": ["Open chat full page", "Sohbeti tam sayfa aç"],
  "صفحة كاملة": ["Full page", "Tam sayfa"],
  "تصغير المحادثة إلى نافذة": ["Shrink chat to a window", "Sohbeti pencereye küçült"],
  "محادثة جديدة": ["New chat", "Yeni sohbet"],
  "بدء محادثة جديدة": ["Start a new chat", "Yeni sohbet başlat"],
  "هل أنت متأكد من مسح المحادثة الحالية وبدء محادثة جديدة؟": ["Are you sure you want to clear the current chat and start a new one?", "Mevcut sohbeti temizleyip yeni bir sohbet başlatmak istediğinizden emin misiniz?"],
  "نعم، محادثة جديدة": ["Yes, new chat", "Evet, yeni sohbet"],
  "بدأت محادثة جديدة.": ["A new chat has started.", "Yeni bir sohbet başladı."],
  "إغلاق المحادثة": ["Close chat", "Sohbeti kapat"],
  "اسأل": ["Ask", "Sor"],
  "عن كتاب أو اشتراك...": ["about a book or subscription...", "bir kitap veya abonelik hakkında..."],
  "اكتب سؤالك للمساعد": ["Write your question to the assistant", "Sorunuzu asistana yazın"],
  "إرسال الرسالة": ["Send message", "Mesajı gönder"],
  "تعذّر معالجة الطلب لحظياً، جرّب مجدداً أو تصفح الأقسام مباشرة.": ["Couldn't process the request right now; try again or browse the sections directly.", "İstek şu anda işlenemedi; tekrar deneyin veya bölümlere doğrudan göz atın."],
  "رشّحت لك من رفوف الدار:": ["I picked these from our shelves:", "Raflarımızdan sizin için seçtiklerim:"],
  "من رفوف الدار الآن:": ["From our shelves now:", "Raflarımızdan şimdi:"],
  "من رف «": ["From the shelf “", "Şu raftan: “"],
  "» اخترت لك:": ["” I picked for you:", "” sizin için seçtim:"],
  "هذا «": ["Here is “", "İşte “"],
  "سعره الورقي": ["its print price is", "basılı fiyatı"],
  "أي كتاب أضيفه لك؟ هذه مختارات، أو اكتب اسم الكتاب:": ["Which book shall I add for you? Here are some picks, or type the book's name:", "Sizin için hangi kitabı ekleyeyim? İşte bazı seçimler, veya kitabın adını yazın:"],
  "سلتك فارغة حالياً. أرشّح لك شيئاً؟": ["Your cart is currently empty. Shall I recommend something?", "Sepetiniz şu anda boş. Bir şey önereyim mi?"],
  "في سلتك": ["In your cart", "Sepetinizde"],
  "منتج:": ["items:", "ürün:"],
  "لا اشتراك نشط في حسابك حالياً. هذه باقات تطبيق القراءة:": ["No active subscription in your account right now. Here are the reading app plans:", "Hesabınızda şu anda aktif abonelik yok. İşte okuma uygulaması paketleri:"],
  "سجّل دخولك أولاً لأعرض طلباتك وفواتيرك من حسابك.": ["Sign in first so I can show your orders and invoices from your account.", "Siparişlerinizi ve faturalarınızı hesabınızdan gösterebilmem için önce giriş yapın."],
  "سجّل دخولك أولاً لأتحقق من اشتراكك.": ["Sign in first so I can check your subscription.", "Aboneliğinizi kontrol edebilmem için önce giriş yapın."],
  "بحثت في فواتير حسابك ولم أجد فاتورة برقم": ["I searched your account invoices and found no invoice numbered", "Hesap faturalarınızda aradım ve şu numaralı faturayı bulamadım:"],
  "تأكد من الرقم أو قل «فواتيري» أعرضها لك.": ["Check the number, or say “my invoices” and I'll show them.", "Numarayı kontrol edin veya “faturalarım” deyin, göstereyim."],
  "لم أجد هذا الكتاب في المتجر حالياً.": ["I couldn't find this book in the store right now.", "Bu kitabı mağazada şu anda bulamadım."],
  /* ---- تصنيفات وأنواع ---- */
  "رومانسي": ["Romance", "Romantik"],
  "فانتازيا": ["Fantasy", "Fantastik"],
  "خيال": ["Fiction", "Kurgu"],
  "غموض": ["Mystery", "Gizem"],
  "تشويق": ["Suspense", "Gerilim"],
  "إثارة": ["Thriller", "Gerilim"],
  "جريمة": ["Crime", "Suç"],
  "رعب": ["Horror", "Korku"],
  "دراما": ["Drama", "Drama"],
  "كوميدي": ["Comedy", "Komedi"],
  "فكاهة": ["Humor", "Mizah"],
  "تاريخ": ["History", "Tarih"],
  "تاريخي": ["Historical", "Tarihî"],
  "حضارة": ["Civilization", "Medeniyet"],
  "ديني": ["Religious", "Dinî"],
  "إسلامي": ["Islamic", "İslami"],
  "روحاني": ["Spiritual", "Manevi"],
  "أطفال": ["Children", "Çocuk"],
  "طفل": ["Child", "Çocuk"],
  "شعر": ["Poetry", "Şiir"],
  "ديوان": ["Poetry collection", "Divan"],
  "قصائد": ["Poems", "Şiirler"],
  "حب": ["Love", "Aşk"],
  "عشق": ["Passion", "Tutku"],
  "حزن": ["Sadness", "Hüzün"],
  "خوف": ["Fear", "Korku"],
  "سحر": ["Magic", "Büyü"],
  "خفيف": ["Light", "Hafif"],
  "نجاح": ["Success", "Başarı"],
  "تحفيز": ["Motivation", "Motivasyon"],
  "عادات": ["Habits", "Alışkanlıklar"],
  "تطوير ذات": ["Self-development", "Kişisel gelişim"],
  "وجداني": ["Emotional", "Duygusal"],
  "كاملة": ["Complete", "Tam"],
  "حُذف": ["Deleted", "Silindi"],
  "أُضيف": ["Added", "Eklendi"],
  "حالياً.": ["currently.", "şu anda."],
  "بكل سهولة.": ["with ease.", "kolayca."],
  "إصدار دار صفقات كتابية": ["A Safaqat Kitabiya publication", "Safaqat Kitabiya yayını"],
  "خريطة الموقع لمحركات البحث": ["Sitemap for search engines", "Arama motorları için site haritası"],
  "السلام عليكم ورحمة الله وبركاته،": ["Peace be upon you,", "Selamün aleyküm,"],
  "السلام عليكم دار صفقات كتابية،": ["Hello Safaqat Kitabiya,", "Merhaba Safaqat Kitabiya,"],
  "تحية طيبة من": ["Warm greetings from", "İçten selamlar:"],
  "شكراً لثقتكم بـ": ["Thank you for trusting", "Güveniniz için teşekkürler:"],
  "مع خالص الشكر لثقتكم،": ["With sincere thanks for your trust,", "Güveniniz için içten teşekkürlerle,"],
  "إدارة": ["Management", "Yönetim"],
  "أودّ تأكيد طلبي لدى": ["I would like to confirm my order with", "Siparişimi şurayla onaylamak istiyorum:"],
  "أودّ تأكيد طلب اشتراكي لدى": ["I would like to confirm my subscription order with", "Abonelik siparişimi şurayla onaylamak istiyorum:"],
  "، وأرجو التفضّل بمراجعته وتجهيزه.": [", please review and prepare it.", ", lütfen inceleyip hazırlayın."],
  "، وأرجو التفضّل بمراجعة الحوالة وتفعيل الباقة.": [", please review the transfer and activate the plan.", ", lütfen havaleyi inceleyip paketi etkinleştirin."],
  "أرجو إرشادي إلى الخطوات التالية، وشكراً لكم.": ["Please guide me to the next steps, thank you.", "Lütfen sonraki adımlarda yol gösterin, teşekkürler."],
  "رسالة جاهزة للإرسال": ["Message ready to send", "Gönderilmeye hazır mesaj"],
  "إغلاق نسخ الرسالة": ["Close message copy", "Mesaj kopyasını kapat"],
  "تم نسخ الرسالة، عبّئ اسمك وبريدك ثم أرسلها إلى الدار.": ["Message copied; fill in your name and email, then send it to the house.", "Mesaj kopyalandı; adınızı ve e-postanızı doldurup yayınevine gönderin."],
  "حدّدنا الرسالة لك، انسخها يدوياً ثم أرسلها إلى الدار.": ["We selected the message for you; copy it manually, then send it to the house.", "Mesajı sizin için seçtik; elle kopyalayıp yayınevine gönderin."],
  "تواصل مع دار صفقات كتابية عبر قنوات التواصل الرسمية للدار، وأرسل لها الرسالة التالية بعد تعبئة اسمك وبريدك الإلكتروني مكان [الاسم] و[البريد]. ستتحقق الدار من هويتك وأعمالك ثم ترد عليك بالخطوات التالية.": ["Contact Safaqat Kitabiya through its official channels and send the following message after filling in your name and email in place of [name] and [email]. The house will verify your identity and works, then reply with the next steps.", "Safaqat Kitabiya ile resmî kanallarından iletişime geçin ve adınızı ve e-postanızı [ad] ve [e-posta] yerine doldurduktan sonra aşağıdaki mesajı gönderin. Yayınevi kimliğinizi ve eserlerinizi doğrulayıp sonraki adımlarla yanıt verecektir."],
  "أنا الكاتب/ة [الاسم]، وأرغب في توثيق حسابي ككاتب لدى الدار.": ["I am the writer [name], and I would like to verify my account as a writer with the house.", "Ben yazar [ad], hesabımı yayınevinde yazar olarak doğrulamak istiyorum."],
  "بريدك الإلكتروني: [البريد]": ["Your email: [email]", "E-postanız: [e-posta]"],
  "بريد آخر": ["Another email", "Başka e-posta"],
  /* ---- ردود المساعد المحلية ---- */
  "فهمتك. قلّي أكثر عن «": ["Got it. Tell me more about “", "Anladım. Şu konuda daha fazla anlatın: “"],
  "فهمتك. حدّد لي أكثر عن «": ["Got it. Tell me more precisely about “", "Anladım. Şu konuyu daha net anlatın: “"],
  "» وأساعدك فيه خطوة بخطوة، أو اطلب كتاباً أو فاتورتك أعرضها لك هنا مباشرة.": ["” and I'll help you step by step, or ask for a book or your invoice and I'll show it here directly.", "” adım adım yardım edeyim; veya bir kitap ya da faturanızı isteyin, burada doğrudan göstereyim."],
  "» وأمشي معك خطوة بخطوة، أو اطلب كتاباً أو فاتورتك أعرضها لك هنا مباشرة.": ["” and I'll walk with you step by step, or ask for a book or your invoice and I'll show it here directly.", "” adım adım sizinle ilerleyeyim; veya bir kitap ya da faturanızı isteyin, burada doğrudan göstereyim."],
  "أهلاً بك! قل «وديني للمكتبة» أو «رشّح لي كتاباً» أو «طلباتي» وسأنفّذ فوراً.": ["Welcome! Say “take me to the library”, “recommend me a book” or “my orders” and I'll do it right away.", "Hoş geldiniz! “Beni kütüphaneye götür”, “bana kitap öner” veya “siparişlerim” deyin, hemen yapayım."],
  "حيّاك الله! جرّب: «وديني للمكتبة»، «أضف كتاباً لسلتي»، «اشتراكي».": ["Welcome! Try: “take me to the library”, “add a book to my cart”, “my subscription”.", "Hoş geldiniz! Deneyin: “beni kütüphaneye götür”, “sepetime kitap ekle”, “aboneliğim”."],
  "العفو، أنا معاك. تحب نكمّل في إيه؟": ["You're welcome, I'm with you. What shall we continue with?", "Rica ederim, sizinleyim. Neyle devam edelim?"],
  "العفو، حاضر. وش نكمل فيه؟": ["You're welcome, at your service. What shall we continue with?", "Rica ederim, hizmetinizdeyim. Neyle devam edelim?"],
  "تمام الحمد لله، مبسوطة إني معاك. إنت عامل إيه النهاردة؟": ["I'm well, thank God, happy to be with you. How are you today?", "İyiyim, hamdolsun, sizinle olmaktan mutluyum. Bugün siz nasılsınız?"],
  "بخير الحمد لله. أنت شلونك اليوم؟": ["Well, thank God. How are you today?", "İyiyim, hamdolsun. Bugün siz nasılsınız?"],
  "قل «وديني للعروض» وأنقلك فوراً، أو افتحها من هنا:": ["Say “take me to offers” and I'll take you right away, or open them from here:", "“Beni kampanyalara götür” deyin, hemen götüreyim; veya buradan açın:"],
  "تتابع طلباتك وفواتيرك من حسابك لحظة بلحظة. قل «طلباتي» وأعرضها لك هنا بعد تأكيدك.": ["You can track your orders and invoices from your account moment by moment. Say “my orders” and I'll show them here after your confirmation.", "Siparişlerinizi ve faturalarınızı hesabınızdan anbean takip edebilirsiniz. “Siparişlerim” deyin, onayınızdan sonra burada göstereyim."],
  "» للقراءة الرقمية باشتراك من المتجر. قل «وديني للاشتراكات» وأنقلك للباقات فوراً.": ["” is for digital reading with a store subscription. Say “take me to subscriptions” and I'll take you to the plans right away.", "” mağaza aboneliğiyle dijital okuma içindir. “Beni aboneliklere götür” deyin, sizi hemen paketlere götüreyim."],
  "» مفعّل. قل «اشتراكي» وأعرض تفاصيله، أو «وديني للاشتراكات» وأنقلك فوراً.": ["” is active. Say “my subscription” and I'll show its details, or “take me to subscriptions” and I'll take you right away.", "” aktif. “Aboneliğim” deyin ayrıntılarını göstereyim; veya “beni aboneliklere götür” deyin hemen götüreyim."],
  "اشتراكك في تطبيق «": ["Your subscription in the “", "Şu uygulamadaki aboneliğiniz: “"],
  "تطبيق «": ["The “", "“"],
  "باقات تطبيق": ["App plans:", "Uygulama paketleri:"],
  "فاتورة ": ["Invoice ", "Fatura "],
  "— الحالة:": ["— status:", "— durum:"],
  "صالحة حتى ": ["valid until ", "geçerlilik: "],
  "منتج.": ["items.", "ürün."],
  "منتج:\n": ["items:\n", "ürün:\n"],
  "وديني للمكتبة": ["take me to the library", "beni kütüphaneye götür"],
  "وديني للاشتراكات": ["take me to subscriptions", "beni aboneliklere götür"],
  "وديني للعروض": ["take me to offers", "beni kampanyalara götür"],
  "اشتراكي": ["my subscription", "aboneliğim"],
  "فواتيري": ["my invoices", "faturalarım"],
  "اعتماد الجديد": ["Approve the new one", "Yenisini onayla"],
  "تفاصيل البيانات التي نجمعها ولماذا وحقوقك فيها في صفحة الخصوصية المرتبطة من تذييل المتجر.": ["Details of the data we collect, why, and your rights are on the privacy page linked in the store footer.", "Topladığımız verilerin ayrıntıları, nedeni ve haklarınız, mağaza alt bilgisindeki gizlilik sayfasındadır."],
  "اقتراح": ["Suggestion", "Öneri"],
  "جاري التثبيت...": ["Installing...", "Yükleniyor..."],
  "اشتراك تطبيق": ["App subscription", "Uygulama aboneliği"],
  "سجّل دخولك بحساب وبريد موثّق أولاً.": ["Sign in with a verified account and email first.", "Önce doğrulanmış hesap ve e-posta ile giriş yapın."],
  "شريط أحدث التعاقدات في الرئيسية": ["Latest contracts strip on the home page", "Ana sayfada en yeni sözleşmeler şeridi"],
  "اللوك الزجاجي الجديد (إطارات شفافة وبطاقات زجاجية)": ["The new glass look (transparent frames and glass cards)", "Yeni cam görünümü (şeffaf çerçeveler ve cam kartlar)"],
  "إرسال فاتورة PDF آلياً لبريد العميل عبر الجسر": ["Automatically send PDF invoice to the customer's email via the bridge", "PDF faturayı köprü üzerinden müşterinin e-postasına otomatik gönder"],
  "بيع اشتراكات تطبيق SAAD": ["Selling SAAD app subscriptions", "SAAD uygulaması abonelikleri satışı"],
  "قسم المعارض والفعاليات": ["Fairs & events section", "Fuarlar ve etkinlikler bölümü"],
  "فاتورة PDF لبريد العميل (مفتاح الكنترول)": ["PDF invoice to customer email (control switch)", "Müşteri e-postasına PDF fatura (kontrol anahtarı)"],
  "نرفق لكم فاتورتكم الرسمية رقم": ["Attached is your official invoice no.", "Resmî faturanız ektedir, no."],
  "، والصادرة بناءً على بيانات تسجيلكم لدينا.": [", issued based on your registration details with us.", ", bizdeki kayıt bilgilerinize göre oluşturulmuştur."],
  "فاتورتك المصممة محفوظة في حسابك بالموقع وظاهرة لديك في «": ["Your designed invoice is saved in your site account and visible to you in “", "Tasarlanmış faturanız site hesabınızda kayıtlı ve şurada görünür: “"],
  "تنعكس أساساً على الموقع وحسابك، وتُرسل إلى بريدك في الوقت نفسه": ["reflected mainly on the site and your account, and sent to your email at the same time", "esas olarak sitede ve hesabınızda yansır, aynı anda e-postanıza gönderilir"],
  "أُرسلت فاتورتك الرسمية بكامل بياناتها إلى بريدك المسجل، و": ["Your official invoice with all its details was sent to your registered email, and", "Resmî faturanız tüm ayrıntılarıyla kayıtlı e-postanıza gönderildi ve"],
  "صدرت فاتورتك الرسمية وهي في طابور الإرسال إلى بريدك المسجل وستصلك قريباً، و": ["Your official invoice was issued and is queued to be sent to your registered email; it will reach you soon, and", "Resmî faturanız oluşturuldu ve kayıtlı e-postanıza gönderim sırasında; yakında ulaşacak ve"],
  "، وتبقى موجودة لديك في الموقع حتى لو تأخر البريد.": [", and it stays available to you on the site even if email is delayed.", ", e-posta gecikse bile sitede sizin için mevcut kalır."],
  "صدرت فاتورتك الرسمية وطُلب إرسالها بكامل بياناتها إلى بريدك المسجل وستصلك قريباً، و": ["Your official invoice was issued and sending it with all details to your registered email was requested; it will reach you soon, and", "Resmî faturanız oluşturuldu ve tüm ayrıntılarıyla kayıtlı e-postanıza gönderilmesi istendi; yakında ulaşacak ve"],
  "صدرت فاتورتك الرسمية وحُفظ": ["Your official invoice was issued and saved", "Resmî faturanız oluşturuldu ve kaydedildi"],
  "، لكن تعذّر تأكيد إرسال نسخة الفاتورة إلى بريدك الآن. لا تقلق:": [", but confirming the invoice copy email failed right now. Don't worry:", ", ancak fatura kopyasının e-postayla gönderimi şu anda onaylanamadı. Endişelenmeyin:"],
  "، وفاتورتك وتحديثاتك موجودة دائماً في الموقع حتى لو انتهت حصة البريد.": [", and your invoice and updates are always on the site even if the email quota runs out.", ", faturanız ve güncellemeleriniz e-posta kotası dolsa bile her zaman sitededir."],
  "بنحدّث الموقع حالياً عشان نرجع لك بتجربة أحلى وأسرع!": ["We're updating the site to come back with a nicer, faster experience!", "Daha güzel ve hızlı bir deneyimle dönmek için siteyi güncelliyoruz!"],
  "تفاصيل الوثيقة": ["Document details", "Belge ayrıntıları"],
  "أهلاً بك في صفقات": ["Welcome to Safaqat", "Safaqat'a hoş geldiniz"],
  "تعذر إرسال الطلب.": ["Couldn't send the request.", "İstek gönderilemedi."],
  "تم الطلب": ["Ordered", "Sipariş verildi"],
  "هذا المنتج": ["This product", "Bu ürün"],
  "جاهزة": ["Ready", "Hazır"],
  "• (مخفي من الإدارة)": ["• (hidden by management)", "• (yönetim tarafından gizli)"],
  "تم الرد": ["Replied", "Yanıtlandı"],
  "» كمنطقتي الطلب متاح من أي منطقة؛ سعر الشحن يُؤكَّد معك من الدار": ["” as my area. Ordering is available from any area; the shipping price is confirmed with you by the house", "” bölgem olarak. Her bölgeden sipariş verilebilir; kargo fiyatı yayınevi tarafından sizinle onaylanır"],
  "على طلبك.": ["on your order.", "siparişinizde."],
  "هل أنت متأكد من إزالة «": ["Are you sure you want to remove “", "Şunu kaldırmak istediğinizden emin misiniz: “"],
  "» من السلة؟": ["” from the cart?", "” sepetten kaldırılsın mı?"],
  "كتب) من السلة؟": ["books) from the cart?", "kitap) sepetten kaldırılsın mı?"],
  "الشحن إلى": ["Shipping to", "Kargo adresi:"],
  "وفي سجل حسابك.": ["and in your account record.", "ve hesap kaydınızda."],
  "على هذا الجهاز.": ["on this device.", "bu cihazda."],
  "افتح صفحة «": ["Open the page “", "Şu sayfayı açın: “"],
  "بريدي الإلكتروني: [البريد]": ["My email: [email]", "E-postam: [e-posta]"],
  "بتتغير كل يوم": ["changes every day", "her gün değişir"],
  "شوف باكج الكتب ده": ["See this book bundle", "Bu kitap paketini görün"],
  "شوف الباكج ده:": ["See this bundle:", "Bu paketi görün:"],
  "للسلة": ["to the cart", "sepete"],
  "نعم، احفظ التعديل": ["Yes, save the edit", "Evet, düzenlemeyi kaydet"],
  "اقرأ «": ["Read “", "Okuyun: “"],
  "» في تطبيق": ["” in the app", "” uygulamada"],
  "اطلب كتاب": ["Order a book", "Kitap sipariş et"],
  "قيّم «": ["Rate “", "Puanlayın: “"],
  "شوف كتاب «": ["See the book “", "Şu kitabı görün: “"],
  "تم التحميل": ["Loaded", "Yüklendi"],
  "تصفح إصدارات": ["Browse releases of", "Şunun yayınlarına göz atın:"],
  "افتح مكتبة «": ["Open the library “", "Şu kütüphaneyi açın: “"],
  "» الرقمية باشتراك واحد": ["” digital library with one subscription", "” dijital kütüphanesi tek abonelikle"],
  "الكتاب": ["The book", "Kitap"],
  "يوم يعمل على": ["days, works on", "gün, çalışır:"],
  "» الآن": ["” now", "” şimdi"],
  "شوف باكج «": ["See the bundle “", "Şu paketi görün: “"],
  "باكج:": ["Bundle:", "Paket:"],
  "نعم، إرسال الطلب": ["Yes, send the request", "Evet, isteği gönder"],
  "جارٍ الإرسال...": ["Sending...", "Gönderiliyor..."],
  "يرجى كتابة اسمك ورقم الجوال بشكل صحيح للتواصل.": ["Please write your name and mobile number correctly for contact.", "İletişim için lütfen adınızı ve cep numaranızı doğru yazın."],
  "باقات الاشتراك في تطبيق": ["Subscription plans in the app", "Uygulamadaki abonelik paketleri"],
  "» للحساب (": ["” for the account (", "” hesap için ("],
  ") بمبلغ": [") for an amount of", ") tutar:"],
  "تأكيد ومتابعة عبر واتساب": ["Confirm and continue via WhatsApp", "WhatsApp ile onaylayıp devam edin"],
  "معاينة": ["Preview", "Önizleme"],
  "تطبيق": ["App", "Uygulama"],
  "تعديل عنوان «": ["Edit address “", "Adresi düzenle: “"],
  "حذف عنوان «": ["Delete address “", "Adresi sil: “"],
  "أفاتار المساعد": ["Assistant avatar", "Asistan avatarı"],
  "(اختياري)": ["(optional)", "(isteğe bağlı)"],
};

/* ============================ المحرك ============================ */

let currentLang = "ar";
try {
  const saved = typeof localStorage !== "undefined" ? localStorage.getItem(LANG_STORAGE_KEY) : null;
  if (LANGS.includes(saved)) currentLang = saved;
} catch (_) {}

export function getLanguage() { return currentLang; }
export function getLocale(lang = currentLang) { return LOCALES[lang] || LOCALES.ar; }
export function isRtl(lang = currentLang) { return lang === "ar"; }

/* أطول عبارة أولاً: بدائل regex مرتبة تنازلياً بالطول، مع حدود عربية حتى لا
 * تُستبدل كلمة قصيرة داخل كلمة أطول (من داخل منطقة). العبارات المنتهية/البادئة
 * بغير حرف عربي («، :، ...) بلا حد من تلك الجهة لأن ما يليها محتوى خارجي. */
const AR_LETTER = /[\u0621-\u064A\u066E-\u06D3]/;
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const SORTED_KEYS = Object.keys(DICT).sort((a, b) => b.length - a.length);
const PHRASE_RE = new RegExp(SORTED_KEYS.map((k) => {
  const pre = AR_LETTER.test(k[0]) ? "(?<![\\u0621-\\u064A\\u066E-\\u06D3\\u064B-\\u0652])" : "";
  const post = AR_LETTER.test(k[k.length - 1]) ? "(?![\\u0621-\\u064A\\u066E-\\u06D3\\u064B-\\u0652])" : "";
  return pre + escapeRe(k) + post;
}).join("|"), "g");

const translateCache = new Map();
export function translateText(text, lang = currentLang) {
  const s = String(text ?? "");
  if (lang === "ar" || !s || !/[\u0600-\u06FF]/.test(s)) return s;
  const cacheKey = lang + "\u0000" + s;
  const hit = translateCache.get(cacheKey);
  if (hit !== undefined) return hit;
  const idx = lang === "en" ? 0 : 1;
  const out = s.replace(PHRASE_RE, (m) => DICT[m]?.[idx] ?? m);
  if (translateCache.size > 4000) translateCache.clear();
  translateCache.set(cacheKey, out);
  return out;
}
/* t: ترجمة سلسلة واجهة بعينها (للوحدات التي تبني نصوصها بنفسها كالمساعد) */
export function t(text, lang = currentLang) { return translateText(text, lang); }

/* Intl: تواريخ وأرقام وعملة بحسب اللغة */
export function formatNumber(value, options, lang = currentLang) {
  return new Intl.NumberFormat(getLocale(lang), options).format(Number(value) || 0);
}
export function formatDate(value, options = { year: "numeric", month: "short", day: "numeric" }, lang = currentLang) {
  if (!value) return "—";
  const d = typeof value?.toDate === "function" ? value.toDate()
    : value?.seconds ? new Date(value.seconds * 1000) : new Date(value);
  return Number.isNaN(d.getTime()) ? "—" : new Intl.DateTimeFormat(getLocale(lang), options).format(d);
}
export function formatMoney(amount, currency, lang = currentLang) {
  const n = formatNumber(amount, { maximumFractionDigits: 2 }, lang);
  return currency ? `${n} ${translateText(currency, lang)}` : n;
}

/* ============================ DOM ============================ */
/* محتوى خارجي لا يُترجم: عناوين الكتب، أسماء المؤلفين ونبذهم، الاقتباسات
 * (لها textEn/textTr)، تعليقات/تقييمات القراء، مقتطفات المؤلفين. */
const SKIP_SELECTOR = [
  "script", "style", "code", "pre", "textarea", "[data-i18n-skip]",
  ".book-card-title", ".book-card-author", ".cart-item-title",
  ".quote-ribbon-text", ".quote-ribbon-author", ".hero-quote-text", ".hero-quote-author",
  "[class*='author-name']", "[class*='book-title']", "[class*='book-desc']",
  "[class*='author-bio']", "[class*='review-text']", "[class*='comment-text']",
  "[class*='snippet-text']", "[class*='quote-text']"
].join(",");
const ATTRS = ["placeholder", "title", "aria-label", "alt"];
const originalText = new WeakMap();   // textNode -> Arabic original
const appliedText = new WeakMap();    // textNode -> last value we wrote
const originalAttrs = new WeakMap();  // element -> {attr: Arabic original}
const appliedAttrs = new WeakMap();   // element -> {attr: last value we wrote}
let applying = false;

function isSkipped(node) {
  const el = node.nodeType === 1 ? node : node.parentElement;
  return !el || Boolean(el.closest?.(SKIP_SELECTOR));
}

export function applyI18n(root, lang = currentLang) {
  if (typeof document === "undefined" || !root) return;
  applying = true;
  try {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const node of nodes) {
      if (!/[\u0600-\u06FF]/.test(node.nodeValue || "") && !originalText.has(node)) continue;
      if (isSkipped(node)) continue;
      if (!originalText.has(node)) originalText.set(node, node.nodeValue);
      /* إن غيّرت الوحدة النص بنفسها (ليس ما كتبناه) فالأصل الجديد هو الحالي */
      if (node.nodeValue !== originalText.get(node) && node.nodeValue !== appliedText.get(node)
          && /[\u0600-\u06FF]/.test(node.nodeValue || "")) {
        originalText.set(node, node.nodeValue);
      }
      const next = lang === "ar" ? originalText.get(node) : translateText(originalText.get(node), lang);
      if (node.nodeValue !== next) node.nodeValue = next;
      appliedText.set(node, next);
    }
    const els = root.nodeType === 1 ? [root, ...root.querySelectorAll("*")] : [...root.querySelectorAll("*")];
    for (const el of els) {
      if (el.closest?.(SKIP_SELECTOR) && !el.matches?.("[aria-label],[title]")) continue;
      for (const attr of ATTRS) {
        const val = el.getAttribute?.(attr);
        if (val == null) continue;
        let store = originalAttrs.get(el);
        if (!store) { store = {}; originalAttrs.set(el, store); }
        let applied = appliedAttrs.get(el);
        if (!applied) { applied = {}; appliedAttrs.set(el, applied); }
        if (!(attr in store)) {
          if (!/[\u0600-\u06FF]/.test(val)) continue;
          store[attr] = val;
        } else if (val !== store[attr] && val !== applied[attr]
                   && /[\u0600-\u06FF]/.test(val)) {
          store[attr] = val; // الوحدة حدّثت القيمة العربية بنفسها
        }
        const next = lang === "ar" ? store[attr] : translateText(store[attr], lang);
        if (val !== next) el.setAttribute(attr, next);
        applied[attr] = next;
      }
    }
    if (document.title) {
      if (!applyI18n._titleAr) applyI18n._titleAr = document.title;
      document.title = lang === "ar" ? applyI18n._titleAr : translateText(applyI18n._titleAr, lang);
    }
  } finally { applying = false; }
}

/* منتقي لغة مخصص بالكامل: كبسولة فاخرة تفتح قائمة منسدلة من صنعنا —
 * ممنوع أي عنصر أصلي للغة (أمر أحمد): لا نافذة نظام، لا قائمة متصفح.
 * العنوان فوق الكبسولة في الإعدادات وفوق القائمة، بلغة الواجهة الحالية،
 * أفقي دائماً (لا ينكسر عمودياً) وصف الإعدادات يأخذ مساحته العادلة كاملة. */
const LANG_NAMES = { ar: "العربية", en: "English", tr: "Türkçe" };
const LANG_CODES = { ar: "AR", en: "EN", tr: "TR" };
let openLangPicker = null;
let langOutsideClickBound = false;

function closeLangMenu(picker, { focus = false } = {}) {
  if (!picker) return;
  picker.querySelector(".saad-lang-menu")?.setAttribute("hidden", "");
  picker.querySelector(".saad-lang-capsule")?.setAttribute("aria-expanded", "false");
  picker.classList.remove("is-open");
  if (openLangPicker === picker) openLangPicker = null;
  if (focus) picker.querySelector(".saad-lang-capsule")?.focus({ preventScroll: true });
}
function openLangMenu(picker, { focusSelected = false } = {}) {
  if (openLangPicker && openLangPicker !== picker) closeLangMenu(openLangPicker);
  picker.querySelector(".saad-lang-menu")?.removeAttribute("hidden");
  picker.querySelector(".saad-lang-capsule")?.setAttribute("aria-expanded", "true");
  picker.classList.add("is-open");
  openLangPicker = picker;
  if (focusSelected) {
    picker.querySelector(`.saad-lang-option[data-lang="${currentLang}"]`)
      ?.focus({ preventScroll: true });
  }
}

function syncSwitcherValues() {
  document.querySelectorAll("[data-saad-lang-picker]").forEach((picker) => {
    const code = picker.querySelector(".saad-lang-code");
    const name = picker.querySelector(".saad-lang-name");
    const capsule = picker.querySelector(".saad-lang-capsule");
    const menuLabel = picker.querySelector(".saad-lang-menu-label");
    if (code) code.textContent = LANG_CODES[currentLang];
    if (name) name.textContent = LANG_NAMES[currentLang];
    if (capsule) capsule.setAttribute("aria-label", `${t("اللغة")}: ${LANG_NAMES[currentLang]}`);
    if (menuLabel) menuLabel.textContent = t("اللغة");
    picker.querySelectorAll(".saad-lang-option").forEach((opt) => {
      const selected = opt.dataset.lang === currentLang;
      opt.setAttribute("aria-selected", String(selected));
      opt.classList.toggle("is-selected", selected);
    });
  });
  document.querySelectorAll(".saad-lang-settings-label")
    .forEach((el) => { el.textContent = t("اللغة"); });
}

export function setLanguage(lang, { persist = true } = {}) {
  if (!LANGS.includes(lang)) lang = "ar";
  currentLang = lang;
  if (persist) { try { localStorage.setItem(LANG_STORAGE_KEY, lang); } catch (_) {} }
  if (typeof document !== "undefined") {
    document.documentElement.lang = lang;
    document.documentElement.dir = isRtl(lang) ? "rtl" : "ltr";
    applyI18n(document.body, lang);
    syncSwitcherValues();
    try { window.dispatchEvent(new CustomEvent("saad:language", { detail: { language: lang } })); } catch (_) {}
  }
  return lang;
}

const SWITCHER_CSS = `
.saad-lang-picker{position:relative;display:inline-flex;flex:0 1 auto;min-width:0;box-sizing:border-box;font:inherit}
.saad-lang-capsule{display:inline-flex;align-items:center;gap:.55rem;min-height:2.75rem;padding:.45rem .85rem;border-radius:999px;border:1px solid var(--sfq-border,rgba(33,20,23,.12));background:linear-gradient(135deg,var(--card-solid,#fff),var(--sfq-bg-alt,#f4ece4));color:var(--text-primary,#24181b);box-shadow:0 8px 22px rgba(52,24,32,.12),inset 0 1px 0 rgba(255,255,255,.5);cursor:pointer;font:inherit;font-size:.86rem;font-weight:800;line-height:1.2;white-space:nowrap;transition:transform .18s ease,border-color .18s ease,box-shadow .18s ease}
.saad-lang-capsule:hover{transform:translateY(-1px);border-color:var(--brand-500,#c4324b);box-shadow:0 12px 28px rgba(52,24,32,.16),inset 0 1px 0 rgba(255,255,255,.5)}
.saad-lang-capsule:focus-visible,.saad-lang-option:focus-visible{outline:none;box-shadow:var(--sfq-focus-ring,0 0 0 3px rgba(196,50,75,.28))}
.saad-lang-code{display:grid;place-items:center;flex:0 0 auto;width:1.9rem;height:1.9rem;border-radius:50%;background:linear-gradient(135deg,var(--brand-600,#a3243a),var(--brand-500,#c4324b));color:#fff8f4;font-size:.66rem;font-weight:900;letter-spacing:.05em;box-shadow:inset 0 1px 0 rgba(255,255,255,.35),0 4px 10px rgba(163,36,58,.3)}
.saad-lang-name{white-space:nowrap;writing-mode:horizontal-tb}
.saad-lang-chevron{flex:0 0 auto;width:.5rem;height:.5rem;margin-inline-start:.1rem;border-inline-end:2px solid currentColor;border-bottom:2px solid currentColor;transform:rotate(45deg) translateY(-1px);transition:transform .18s ease;opacity:.75}
.saad-lang-picker.is-open .saad-lang-chevron{transform:rotate(225deg) translateY(-1px)}
.saad-lang-menu{position:absolute;top:calc(100% + .55rem);inset-inline-end:0;z-index:1200;width:min(18.5rem,calc(100vw - 2rem));box-sizing:border-box;padding:.65rem;border-radius:1.35rem;border:1px solid var(--sfq-border,rgba(33,20,23,.12));background:var(--card-solid,#fff);color:var(--text-primary,#24181b);box-shadow:0 28px 64px rgba(33,20,23,.24),inset 0 1px 0 rgba(255,255,255,.45);animation:saad-lang-in .18s ease}
.saad-lang-menu[hidden]{display:none!important}
@keyframes saad-lang-in{from{opacity:0;transform:translateY(-6px) scale(.98)}to{opacity:1;transform:none}}
.saad-lang-menu-label{display:block;padding:.3rem .6rem .6rem;font-size:.78rem;font-weight:850;line-height:1.4;color:var(--text-secondary,#5e4a4f);white-space:nowrap;writing-mode:horizontal-tb}
.saad-lang-list{display:grid;gap:.4rem}
.saad-lang-option{display:flex;align-items:center;gap:.7rem;width:100%;min-height:3rem;box-sizing:border-box;padding:.5rem .7rem;border-radius:999px;border:1px solid transparent;background:transparent;color:inherit;cursor:pointer;font:inherit;font-size:.92rem;font-weight:750;line-height:1.3;text-align:start;white-space:nowrap;transition:background .15s ease,transform .15s ease}
.saad-lang-option:hover{background:var(--sfq-bg-alt,#f4ece4);transform:translateY(-1px)}
.saad-lang-option .saad-lang-code{width:2rem;height:2rem}
.saad-lang-option-name{flex:1 1 auto;min-width:0;white-space:nowrap;writing-mode:horizontal-tb}
.saad-lang-check{flex:0 0 auto;width:1.35rem;height:1.35rem;display:grid;place-items:center;border-radius:50%;font-size:.8rem;font-weight:900;opacity:0}
.saad-lang-option.is-selected{background:linear-gradient(135deg,var(--brand-600,#a3243a),var(--brand-500,#c4324b));color:#fff8f4;box-shadow:0 10px 24px rgba(163,36,58,.28)}
.saad-lang-option.is-selected .saad-lang-code{background:rgba(255,248,244,.18);box-shadow:inset 0 0 0 1px rgba(255,248,244,.45)}
.saad-lang-option.is-selected .saad-lang-check{opacity:1;background:rgba(255,248,244,.2)}
.saad-lang-settings-row{display:grid;grid-template-columns:minmax(0,1fr);gap:.6rem;width:100%;box-sizing:border-box;margin-top:1.15rem;padding-top:1.15rem;border-top:1px solid var(--sfq-divider-color,rgba(33,20,23,.14))}
.saad-lang-settings-label{display:block;min-width:0;font-weight:850;line-height:1.45;color:var(--text-primary,#24181b);white-space:nowrap;writing-mode:horizontal-tb;word-break:normal;overflow-wrap:normal}
.saad-lang-settings-row .saad-lang-picker{display:flex;width:100%}
.saad-lang-settings-row .saad-lang-capsule{width:100%;min-height:3rem;justify-content:flex-start}
.saad-lang-settings-row .saad-lang-name{flex:1 1 auto;text-align:start}
.saad-lang-settings-row .saad-lang-menu{inset-inline:0;width:100%}
@media (prefers-reduced-motion:reduce){.saad-lang-capsule,.saad-lang-chevron,.saad-lang-option{transition:none}.saad-lang-menu{animation:none}}
`;
function makeSwitcher(className) {
  const picker = document.createElement("div");
  picker.className = "saad-lang-picker " + (className || "");
  picker.setAttribute("data-saad-lang-picker", "");
  picker.setAttribute("data-i18n-skip", "");

  const capsule = document.createElement("button");
  capsule.type = "button";
  capsule.className = "saad-lang-capsule";
  capsule.setAttribute("aria-haspopup", "listbox");
  capsule.setAttribute("aria-expanded", "false");
  capsule.setAttribute("aria-label", `${t("اللغة")}: ${LANG_NAMES[currentLang]}`);
  capsule.innerHTML = `<span class="saad-lang-code" aria-hidden="true">${LANG_CODES[currentLang]}</span>`
    + `<span class="saad-lang-name">${LANG_NAMES[currentLang]}</span>`
    + `<span class="saad-lang-chevron" aria-hidden="true"></span>`;

  const menu = document.createElement("div");
  menu.className = "saad-lang-menu";
  menu.hidden = true;
  const menuLabel = document.createElement("span");
  menuLabel.className = "saad-lang-menu-label";
  menuLabel.textContent = t("اللغة");
  const list = document.createElement("div");
  list.className = "saad-lang-list";
  list.setAttribute("role", "listbox");
  list.setAttribute("aria-label", "Language / اللغة / Dil");
  for (const lang of LANGS) {
    const opt = document.createElement("button");
    opt.type = "button";
    opt.className = "saad-lang-option" + (lang === currentLang ? " is-selected" : "");
    opt.dataset.lang = lang;
    opt.setAttribute("role", "option");
    opt.setAttribute("aria-selected", String(lang === currentLang));
    opt.innerHTML = `<span class="saad-lang-code" aria-hidden="true">${LANG_CODES[lang]}</span>`
      + `<span class="saad-lang-option-name">${LANG_NAMES[lang]}</span>`
      + `<span class="saad-lang-check" aria-hidden="true">✓</span>`;
    opt.addEventListener("click", () => { setLanguage(lang); closeLangMenu(picker, { focus: true }); });
    list.appendChild(opt);
  }
  menu.append(menuLabel, list);
  picker.append(capsule, menu);

  capsule.addEventListener("click", () => {
    if (openLangPicker === picker) closeLangMenu(picker);
    else openLangMenu(picker);
  });
  picker.addEventListener("keydown", (e) => {
    const options = [...picker.querySelectorAll(".saad-lang-option")];
    const idx = options.indexOf(document.activeElement);
    if (e.key === "Escape" && openLangPicker === picker) {
      e.preventDefault(); closeLangMenu(picker, { focus: true });
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (openLangPicker !== picker) { openLangMenu(picker, { focusSelected: true }); return; }
      const next = e.key === "ArrowDown"
        ? options[(idx + 1) % options.length]
        : options[(idx - 1 + options.length) % options.length];
      next?.focus({ preventScroll: true });
    } else if ((e.key === "Home" || e.key === "End") && openLangPicker === picker) {
      e.preventDefault();
      (e.key === "Home" ? options[0] : options[options.length - 1])?.focus({ preventScroll: true });
    }
  });
  if (!langOutsideClickBound) {
    langOutsideClickBound = true;
    document.addEventListener("click", (e) => {
      if (openLangPicker && !openLangPicker.contains(e.target)) closeLangMenu(openLangPicker);
    });
  }
  return picker;
}

function injectSwitchers() {
  if (!document.getElementById("saad-lang-css")) {
    const style = document.createElement("style");
    style.id = "saad-lang-css"; style.textContent = SWITCHER_CSS;
    document.head.appendChild(style);
  }
  const actions = document.querySelector(".banner-actions");
  if (actions && !actions.querySelector("[data-saad-lang-picker]")) {
    actions.insertBefore(makeSwitcher("saad-lang-header"), actions.firstChild);
  }
  /* صف لغة داخل بطاقة المظهر: العنوان فوق الكبسولة، وكلٌّ منهما بعرض الصف كاملاً */
  const card = document.querySelector(".settings-card-appearance");
  if (card && !card.querySelector(".saad-lang-settings-row")) {
    const row = document.createElement("div");
    row.className = "saad-lang-settings-row";
    row.setAttribute("data-i18n-skip", "");
    const label = document.createElement("span");
    label.className = "saad-lang-settings-label";
    label.textContent = t("اللغة");
    row.append(label, makeSwitcher("saad-lang-settings"));
    card.appendChild(row);
  }
}

let observer = null;
export function initI18n() {
  if (typeof document === "undefined" || observer) return;
  document.documentElement.lang = currentLang;
  document.documentElement.dir = isRtl(currentLang) ? "rtl" : "ltr";
  const start = () => {
    injectSwitchers();
    if (currentLang !== "ar") applyI18n(document.body, currentLang);
    let queued = false;
    observer = new MutationObserver((mutations) => {
      if (applying || queued) return;
      const relevant = mutations.some((m) => m.type === "childList" ? m.addedNodes.length : true);
      if (!relevant) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        injectSwitchers();
        if (currentLang !== "ar") applyI18n(document.body, currentLang);
        else syncSwitcherValues();
      });
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true,
      attributes: true, attributeFilter: ATTRS });
  };
  if (document.body) start();
  else document.addEventListener("DOMContentLoaded", start, { once: true });
}

if (typeof window !== "undefined") {
  window.SaadI18n = { getLanguage, setLanguage, t, translateText, formatDate, formatNumber, formatMoney, DICT };
  initI18n();
}
