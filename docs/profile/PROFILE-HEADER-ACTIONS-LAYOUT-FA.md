# اصلاح چیدمان هدر پروفایل MAZE

مبنای تغییر: `cc-maze-1.0.zip`

## هدف

انتقال کنترل‌های مالک/بازدیدکننده به داخل هدر پروفایل، زیر ردیف آواتار و آمار، و انتقال خط جداکنندهٔ پایین از نوار دکمه‌ها به خود هدر.

## تغییرات

### `src/features/profile/ProfilePage.tsx`

- بلوک `.profile-actions` از خواهرِ مستقل هدر به داخل `<header className="profile-heading-card">` منتقل شد.
- ترتیب DOM اکنون چنین است:
  1. `.profile-identity-block` — آواتار و نام/اطلاعات پروفایل
  2. `.profile-stat-list` — Mazes، Followers و Following
  3. `.profile-actions` — دکمه‌های متناسب با مالک یا بازدیدکننده
- شرط‌های `isOwner` و منطق رویدادهای Edit Profile، Settings، Follow و Message بدون تغییر باقی ماندند.

### `src/features/profile/profile-page.css`

- `.profile-heading-card` اکنون ردیف دکمه‌ها را با `grid-column: 1 / -1` در تمام عرض هدر قرار می‌دهد.
- فاصلهٔ بین ردیف اطلاعات و ردیف دکمه‌ها با `row-gap` مستقل تنظیم می‌شود.
- `border-bottom` و فضای انتهایی به `.profile-heading-card` منتقل شدند.
- Border و padding پایین از `.profile-actions` حذف شدند تا خط جداکننده فقط یک‌بار و در انتهای کل هدر نمایش داده شود.
- در عرض‌های موبایل، هدر تک‌ستونه است و ترتیب آواتار/هویت، آمار، سپس دکمه‌ها حفظ می‌شود.

### `scripts/check-layout.mjs`

- آزمون ساختاری اضافه شد تا کنترل کند `.profile-actions` داخل `.profile-heading-card` باشد.
- آزمون CSS کنترل می‌کند نوار دکمه‌ها تمام عرض هدر را بگیرد و Border پایین فقط روی هدر باشد.

## مواردی که تغییر نکردند

- API و منطق Follow/Unfollow
- رفتار مالک در برابر بازدیدکننده
- فرم Edit Profile و Settings
- مدل Identity و Wallet
- سایر صفحات، Header کلی و Bottom Navigation
- قرارداد رنگ و تم‌ها

## اعتبارسنجی

- `node scripts/check-layout.mjs`: موفق
- `node scripts/check-css-duplicates.mjs`: موفق؛ ۲۲ فایل CSS فعال
- `node scripts/check-svg-theme.mjs`: موفق
- `node scripts/check-platform-contracts.mjs`: موفق
- TypeScript `transpileModule` برای `ProfilePage.tsx`: موفق
- PostCSS Parse برای `profile-page.css`: موفق

Build کامل Vite/TypeScript و تست بصری مرورگر در این محیط اجرا نشده‌اند.
