# بازطراحی ریشه‌ای پالت رنگ MAZE

## قانون رنگ

- Light: فقط `#FFFFFF` و `#000000`؛ زمینه سفید و جوهر/اکسنت سیاه.
- Dark: فقط `#000000` و `#FFFFFF`؛ زمینه سیاه و جوهر/اکسنت سفید.
- Grass: فقط `--dark-spruce: #0d2818` و `--radioactive-grass: #70e000ff`.

## تغییرات

1. `src/styles/theme-tokens.css`: بازنگاشت توکن‌های معنایی، رنگ متن/سطح/خط/ناوبری/آیکون و aliasهای قدیمی به دو رنگ مجاز هر تم. حذف توکن‌های Glass مخصوص دکمه کیف پول.
2. `src/styles/style.css`: حذف کامل Liquid Glass از دکمه‌های مهمان و جایگزینی با سطح ساده، تخت و رنگی از توکن‌های تم؛ Hover و Active با جابه‌جایی دو رنگ اصلی. پالت Header نیز دو‌رنگ شد.
3. `src/styles/site.css`: رنگ فعال Theme Switcher به توکن تم واگذار شد و سواچ Grass از سبز سوم به Dark Spruce تغییر کرد.
4. `src/features/maze/styles/maze-site.css`: پل رنگی قدیمی Maze به توکن‌های سراسری متصل شد و گارد نهایی برای پنل‌ها، کارت‌ها و کنترل‌ها اضافه شد.
5. `public/css/images/wallet-bg-light.svg`, `wallet-bg-dark.svg`, `wallet-bg-grass.svg`: رنگ‌های خارج از قرارداد در تصاویر پس‌زمینه به دو رنگ مجاز همان تم تبدیل شدند.
6. `scripts/check-svg-theme.mjs`: اعتبارسنجی پالت دو‌رنگ برای سه SVG پس‌زمینه اضافه شد و الزام آیکون Grass به `--radioactive-grass` تغییر کرد.

## اعتبارسنجی

- `node scripts/check-css-duplicates.mjs`: موفق؛ ۲۲ فایل CSS فعال، بدون تکرار selector/property.
- `node scripts/check-svg-theme.mjs`: موفق؛ قرارداد SVG و پالت سه پس‌زمینه بررسی شد.
- Build کامل و TypeScript اجرا نشدند؛ بسته فاقد `node_modules` است.

## محدوده‌های خارج از رنگ رابط

لوگوها و نشان‌های رسمی سرویس‌های ثالث، favicon مرورگر و metadata آیکون کیف پول، برند-دارایی هستند و عمداً در این تغییر recolor نشده‌اند. این موارد نباید به‌عنوان رنگ تم رابط تلقی شوند.
