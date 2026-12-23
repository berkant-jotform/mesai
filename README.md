# Mesai

ARGE Portal çalışma saatlerini hesapla ve haftanı planla. / Calculate work hours and plan your week in ARGE Portal.

**Version:** [version.json](version.json) · Tarayıcı yer işareti aracı. Önizleme örnek veri kullanır; gerçek portal hesabı gerektirmez.

## 3.6.11

- ARGE Portal tarayıcı kayıtlarını silse bile izinlerin, planların ve ayarların geri gelir. Mesai aynı tarayıcıda ikinci bir kopya tutar.
- “Planı sıfırla” artık izin ve OOO kayıtlarını silmez; yalnızca planladığın saatleri sıfırlar.
- Portal seni yeni bir kimlik numarasıyla gösterirse izinlerin ve planların seninle gelir.
- Çıkışı ertesi güne taşan bir saat yazarsan Mesai kontrol etmeni ister.
- Saydam’da Ayarlar, büyük gün görünümü ve küçük pencereler daha okunaklı.
- 2027 Jotform tatilleri eklendi: 12 Mart, 20–21 Mayıs ve 28 Ekim idari izin. Şirket takvimini içe aktarırken yalnızca TR tatilleri alınır.
- Hafta sonu çalışması görünür ama hedefe sayılmaz. Cumartesi iş günüyse Ayarlar’dan ekleyebilirsin.
- Takım saatleri artık yalnızca bir hatırlatma; çıkış saatini değiştirmez ve uyarı rengi kullanmaz.

## 3.6.10

- İki aya yayılan haftalarda Mesai önce bu tarayıcıda doğrulanmış ARGE kayıtlarını kullanır. Eksik ayı bir kez okumayı dener ve seçili aya döner. Doğrulanamayan ay beklemede görünür.
- Eksik portal görünümü, daha önce doğrulanmış bir kaydı silmez. ARGE bir kaydın artık bulunmadığını doğrularsa Mesai önce sorar.
- Fazla çalışma ve telafi, ait oldukları ayın hedefi üzerinden hesaplanır.

## 3.6.9

- Ay değişen haftalarda o ayın fazla çalışma süresi yeniden görünüyor. Kum saati, toplamın ne kadarının hedefe sayıldığını gösteriyor.
- Saydam’da **Cuma planı**na tıklayarak tahminde kullanılan giriş saatini görebilir ve değiştirebilirsin.

## 3.6.8

- İki aya yayılan bir haftada hedef, her aya düşen iş günü sayısına göre bölünür. Mesela 30 Kasım haftasında Kasım için 9, Aralık için 36 saat gerekir.
- Telafi, bu haftanın aynı aya düşen iş günleri arasında yapılır. Mesai iki ayın hedefini ve kalan süresini ayrı gösterir. OOO süresi, kaydın ait olduğu ayın hedefine eklenir.

## 3.6.7

- Kaydetme beklerken sekme kapanırsa değişiklikler Mesai yeniden açıldığında geri gelir. İki sekmede aynı anda yapılan ilk ayarlar da korunur.
- Saydam’da Cuma çıkışı ve Telafi günü, planlama çubuğunun hemen üstünde.

## 3.6.6

- Sekmeler aynı anda kaydetmeye çalıştığında izin, plan ve ayarlar sırayla kaydedilir. Yeni yer işaretini ekledikten sonra açık ARGE sekmelerini de yenile.
- Sor’da **Cuma izin** yazınca izin kaydedilir. **Cuma izin alsam?** bir önizleme açar. Kaydın sonucunu Sor’da görürsün.
- Büyük saat bugünkü çıkışını ya da seçili günün planını gösterir. Cuma çıkışı ve günlük hedeften fark daha küçük gösterilir.

## 3.6.5

- Saydam’da planladığın çıkış öne çıkar. Çıkış planı yoksa haftalık hedefin ne zaman dolacağı öne çıkar, 9 saat bilgisi küçük kalır.
- Kısa bir cuma planlarken telafi gününün önerilen çıkışını görebilir, günler arasında geçebilirsin.
- Gün ve Kum saati görünümlerinde planlanan saatler ile çalışılan saatler ayrı kalır. Hedefe yetişmeyen planlarda eksik süre gösterilir.

## 3.6.0 — Daha sağlam kayıtlar, Sor ve temaya uygun efektler

- Aynı tarayıcıdaki sekmeler tema, ayar ve planları birbirinin üstüne yazmadan paylaşır. Tek temalı yer işaretleri, tüm temalı paketin seçimini değiştirmez.
- Sor, Türkçe saatleri ve süreleri daha iyi ayırır: “9.30’da gelmek” ile “9:30 saat çalışmak” farklıdır; belirsiz “9 30” için sorar. Çıkış denemelerinde zorunlu saatler bir not olarak görünür; kendiliğinden OOO eklenmez.
- İsteğe bağlı sıcak sesler; açılışta ve gerçekleşen hedeflerde temaya uygun hareketler. Konfeti yok. Sesler varsayılan olarak kapalıdır; hareketler Ayarlar’dan kapanır ve hareketi azalt tercihine uyar.
- Bozuk yedekler kayıtların üstüne yazmaz; kaydetme sorunu görünür kalır. Yeni sürümde güncelleme için yer işaretini yeniden ekle; kayıtlarını silmen gerekmez.

[3.6.0 release notes](docs/RELEASE-3.6.0.md) · [QA and acceptance](docs/QA-3.6.0.md)

![Three-step workflow overview](docs/images/workflow.svg)

## Start here

[Kurulum ve örnek önizleme / Setup and sample preview](https://berkant-jotform.github.io/mesai/).

Kurulum sayfasını aç, yüklemek istediğin temayı seç ve **Hazır** yazınca **Mesai** düğmesini yer işaretleri çubuğuna sürükle. ARGE Portal’da PDKS (personel giriş-çıkış) kartını açıp yer işaretine tıkla. Önce kurulum sayfasındaki örnek önizlemeyi deneyebilirsin.

[Adım adım kullanım / Step-by-step guide](docs/GETTING_STARTED.md).

## What needs configuration

| Item | What to know |
| --- | --- |
| Kurulum / Installation | Use the linked setup page; there is no executable installer. |
| Portal erişimi / Portal access | Needed only for real records, not for the sample preview. |
| Güncelleme / Update | Drag the bookmark again after a new version; old bookmarks do not update themselves. |

## Downloads and help

- [Download and build guide](docs/DOWNLOADS.md) — source files versus packaged apps.
- [Developer reference](docs/REFERENCE.md) — workflow details and relevant limits.
- [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [Usage and licensing](USAGE.md).

### 3.2.5

Şövalye görünümü tek bir resimli çerçeve olarak yeniden kuruldu. Açık ve koyu görünüm aynı yerleşimi kullanır; Sor, ayarlar ve geçmiş çerçevenin içinde açılır. Hesaplama kuralları değişmedi.

### 3.2.1
Şövalye görünümü el yazması düzeniyle yeniden işlendi: çiçekli kenarlar, kale detayı, gömülü Gotik ve kaligrafik yazı tipleri. Göksel saatin iç kadranı ve rakamları yenilendi. Hesap kuralları değişmedi.

3.2.5 fixes artwork and font loading on portals that restrict image/font URLs. Bundled artwork renders to canvas and fonts load from bytes; no host policy changes are required. Restricted-policy browser fixture: `source/mesai/test/csp-preview.html`.

3.2.5 adds a visible theme menu, close controls for open panels, Escape dismissal, consistent Cep/minimize behavior and themed progress marks.

3.2.5 replaces symbolic theme swatches with real light/dark layout previews, adds a ruler-linked drafting cursor effect to the website, and credits Berkant with a Slack feedback invitation.


## 3.3.0 — Saydam

Saydam adds a light glass appearance with Day and Hourglass views. Try it on the install page, then replace your bookmark to update. See [release provenance and build notes](docs/SAYDAM-RELEASE.md) before changing application source.

## 3.3.1 — Saydam QA fixes

Short windows keep the toolbar reachable; narrow toolbars wrap. Hourglass labels fit the frame. Invalid time entries show a readable error without changing the plan, reverse-calculator fields have accessible labels, and compact OOO confirmation has a readable primary action. Forecasts that pass midnight show the correct weekday.

92 baseline calculator/question tests pass. Browser checks used isolated portal fixtures, not a signed-in ARGE account; see [Saydam QA](docs/SAYDAM-QA.md).

## 3.4.0 — Bozkır themes; one source again

- Two new light themes: **Bozkır · atlı** (mounted archer) and **Bozkır · okçu** (standing). Illustrated steppe pages (eagle, running herd, yurts, river, a resting wolf companion), the planner in the page's empty parchment, never stretched. Nova Cut carved lettering (Latin text with Turkish glyphs), kilim bands, steppe colours for the time bars. Compact and Cep sizes included.
- Knight and Göksel saat art re-encoded as AVIF: reduced payload size; compare the rendered delivery with the source artwork at the intended screen size. The bookmark is ~1.41M characters (the project checks an internal size budget; actual browser installation remains a separate acceptance check).
- Saydam's 3.3.1/3.3.2 fixes are back in the modular source (src/); the compiled-export build is retired. A forecast that passes midnight now shows the right weekday everywhere (also in Sor answers).
- Sor understands more questions: “bugün 18:20’de çıkarsam kaç saat olur?” (that day’s hours and when the week completes), “her gün 9:30 saat yaparsam cuma kaçta çıkarım?” (9:30 / 9.30 / 9 saat 30 dk = 9 h 30 min), “bugün 9.30 saat çalışırsam kaçta çıkarım?” (keeps the length you named), English equivalents; today’s exit answers also show when the daily 9 h complete.
- Test commands: `npm test`, `npm run e2e` and `npm run audit`. Acceptance applies to the exact rebuilt artifact and recorded environment; signed-in ARGE and Safari checks are reported separately.

## 3.3.2 — Both Saydam views in compact size

The middle window size now keeps Saydam's Day and Hourglass views, day selection, time edits, OOO, reverse calculator, questions and menus. Its native glass layout replaces the old summary card. Controls wrap on narrow screens, overlays scroll and dismiss cleanly, and Expand preserves the selected view.

## Theme-specific installation

The main setup button always installs the **full package**, with **Saydam / Liquid glass** as the initial appearance. The smaller bookmark button sits directly beneath the preview theme controls and follows the theme you are trying. It contains only that theme’s appearance assets and keeps the calculator, planning, Ask, Reverse, language and supported color settings. A smaller payload is intended to reduce loading work; timing depends on the browser and portal.

Use the main **Mesai** button if you want to switch between appearances inside the tool. A single-theme bookmark does not offer other themes; return to the setup page to choose another variant. There is no separate installation selector. Bozkır includes both mounted and standing artwork, with an Atlı / Okçu switch in every window size.

The optional single-theme button and Copy stay disabled until the chosen code has loaded and passed version/size checks. A failed load clears the link rather than keeping a previously selected theme. The main button already contains the full build. Selecting a preview theme fetches its bundle and puts its full code in that separate bookmark; the bookmark itself does not need a remote script loader.

[User guide, Turkish and English](docs/GETTING_STARTED.md) covers the daily milestone versus weekly forecast, day editing, OOO, leave/holidays, team hours, Ask, Reverse, window controls, backup and updates.

## 3.4.1 — Smaller bookmarks and clearer answers

- Theme-specific self-contained bookmarks, plus the full package; update links retain the installed variant.
- Sor distinguishes today's daily milestone from the weekly forecast and mandatory hours. It asks for a missing arrival instead of inventing one and rejects invalid times without applying a plan.
- English decimal hours, compact `9h30m` durations and hourly time-off questions are supported alongside Claude's duration/OOO/midnight fixes.
- Installation help covers the controls and calculations in Turkish and English. `npm run build`, `npm test`, and `npm run test:distribution` validate source and published bundles.

## 3.4.2 — Full package first

A larger main install button includes all themes. Optional smaller bookmarks sit below the live preview. The picker order is Saydam, Knight, Bozkır, Timeline, Columns, Celestial clock. Bozkır has horse and Cuman-mask controls for mounted and standing artwork, grouped together on the page and in the tool.

## 3.4.3 — Bozkır switch and preview-linked install

Atlı / Okçu is available directly in Bozkır at full, compact and pocket sizes, preserving plans and open questions. Both Bozkır bookmarks include both paintings. The standing compact header clears its painted border. The smaller install button is visible below the preview controls, follows the selected theme, and shows the size saving against the full package.

## 3.4.5 — Responsive workspaces

Bozkır places its summary above a wider timeline and keeps the information/editor inside a scrolling parchment workspace. Header navigation, actions and close control reflow as groups. Saydam separates scrolling content from its fixed editor, bounds panels to their pane, and uses native readable hourglass day labels instead of scaled SVG annotations. Compact mode reuses its existing day navigation.

## 3.4.6 — Edge-case recovery

Validation stays inside the active panel, numeric settings respect their input bounds, and Bozkır fits available height without cropping the frame. Compact Settings remains reachable through Appearance. Turkish/light layouts were checked with short windows, warnings, missing selections and duplicate simulated PDKS cards.
