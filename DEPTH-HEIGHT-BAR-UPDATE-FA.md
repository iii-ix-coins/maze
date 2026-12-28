# نوار خودکار ارتفاع و عمق Miner

بر پایهٔ `add-cloud-refined.zip`، نوار ارتفاع/عمق مطابق تصویر مرجع به جهان مهمان Miner اضافه شد.

## رفتار

- نوار با عرض ۱۸ پیکسل در لبهٔ چپ viewport ثابت می‌ماند و به حرکت افقی دوربین وابسته نیست.
- بخش آسمان سفید با متن سیاه است و شش بلوک ۵۰ متری را با برچسب‌های `300M`، `250M`، `200M`، `150M`، `100M` و `50M` نشان می‌دهد.
- از سطح زمین به پایین، پس‌زمینه مشکی و متن سفید است و عمق را با برچسب‌های `-50M`، `-100M` و به همین ترتیب برای تمام ردیف‌های قابل نمایش نشان می‌دهد.
- هر ردیف نوار دقیقاً معادل یک بلوک ۵۰×۵۰ جهان است.
- لایهٔ داخلی نوار همان انتقال عمودی و ضریب زوم عمودی دوربین را دریافت می‌کند؛ بنابراین موقعیت مرز سطح و همهٔ درجه‌ها هنگام pan و zoom با بلوک‌ها هم‌تراز می‌ماند، درحالی‌که قاب بار در سمت چپ صفحه ثابت است.
- نوار `pointer-events: none` دارد و با کنترل‌های بازی یا حرکت ماشین تداخلی ندارد.

## فایل‌های تغییرکرده

- `src/features/miner/GuestMinerWorld.tsx`
- `src/features/miner/guest-miner-world.css`
- `src/features/miner/guest-miner-depth-height.ts` (جدید)
- `src/features/miner/guest-miner-depth-height.test.ts` (جدید)

## اعتبارسنجی

- منطق تولید برچسب‌ها برای ارتفاع مثبت و عمق منفی با Node اجرا و بررسی شد.
- نحو TypeScript/TSX فایل‌های تغییرکرده با TypeScript transpile بررسی شد.
- `scripts/check-layout.mjs`، `scripts/check-css-duplicates.mjs`، `scripts/check-single-palette.mjs` و `scripts/check-platform-contracts.mjs` موفق بودند.
- اجرای کامل build، Vitest و typecheck پروژه در این محیط ممکن نبود؛ `node_modules` موجود نیست و تایپ‌های `node` و `vite/client` در دسترس نیستند.
