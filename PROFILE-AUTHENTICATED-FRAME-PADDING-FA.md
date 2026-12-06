# اصلاح فاصله داخلی قاب Profile در حالت Login

## مبنای تغییر

`ui-prof-1.1.zip`

## رفتار نهایی

- تغییر فقط وقتی فعال است که `isAuthenticated === true` و مسیر جاری Profile باشد.
- در حالت Logout هیچ Modifier جدیدی به `.route-page` اضافه نمی‌شود؛ `PageAccessGate` و padding موجود آن بدون تغییر می‌مانند.
- سایر صفحات Login نیز همان padding قبلی را حفظ می‌کنند.
- فاصله بالای Profile از `margin-top` روی `.profile-heading-card` حذف و به padding بالای قاب مشترک منتقل شده است.
- padding چهار جهت قاب Profile برابر و responsive است: `clamp(12px, 1.2vw, 14px)`.
- padding سمت راست هنگام نمایش Scrollbar افزایش نمی‌یابد؛ مقدار آن با حالت بدون Scrollbar یکسان می‌ماند.
- نوار اسکرول سفارشی در محدوده رزروشده سمت راست قرار می‌گیرد و وارد عرض محتوای Profile نمی‌شود.

## فایل‌های تغییرکرده

1. `src/app/router.tsx`
   - افزودن کلاس `route-page--authenticated-profile` فقط برای کاربر احراز‌شده در Route پروفایل.

2. `src/styles/site.css`
   - تعریف inset فشرده و متقارن مخصوص Profile احراز‌شده.
   - اعمال padding مساوی در هر چهار جهت.
   - خنثی‌کردن افزایش padding راست در حالت `data-scrollbar-visible="true"`.
   - قرار دادن hit-area و track/thumb اسکرول در محدوده gutter سمت راست.

3. `src/features/profile/profile-page.css`
   - حذف `margin-top` از `.profile-heading-card`؛ فاصله از طریق قاب والد تأمین می‌شود.

4. `scripts/check-layout.mjs`
   - افزودن کنترل Regression برای کلاس Profile احراز‌شده، padding متقارن، جایگاه Scrollbar و حذف margin بالای Heading.
   - به‌روزرسانی دو انتظار قدیمی نام‌گذاری تب‌ها تا با نام‌های واقعی `Games` و `Treasuries` در همین ZIP هماهنگ باشند.

## عدم تغییر در Logout

Modifier فقط با شرط `isAuthenticated && route?.id === 'profile'` اضافه می‌شود. در حالت Logout، Router به `PageAccessGate` می‌رود و کلاس `route-page--authenticated-profile` وجود ندارد. هیچ Rule برای `.feature-page-shell--access` یا CSS خود Logout تغییر نکرده است.

## اعتبارسنجی

- `node scripts/check-layout.mjs`: موفق
- `node scripts/check-css-duplicates.mjs`: موفق؛ ۲۲ فایل CSS فعال
- `node scripts/check-svg-theme.mjs`: موفق
- `node scripts/check-platform-contracts.mjs`: موفق
- PostCSS parse برای `site.css` و `profile-page.css`: موفق
- Syntax transpile فایل `router.tsx`: موفق
- `node_modules` در ZIP ورودی موجود نبود؛ Vite Build و TypeScript project-wide typecheck اجرا نشده‌اند.
- تست بصری واقعی مرورگر در این محیط انجام نشده است.
