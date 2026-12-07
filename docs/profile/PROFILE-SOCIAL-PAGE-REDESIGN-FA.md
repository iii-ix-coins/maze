# بازطراحی صفحه پروفایل MAZE — ff-maze-1.1

## هدف طراحی

صفحه پروفایل از ساختار قبلی مبتنی بر MegaMenu و کارت‌های تنظیمات به صفحه‌ای اجتماعی و مبتنی بر هویت کاربر تبدیل شد. قاب کلی سایت، Header، Dock، انتخاب تم، پس‌زمینه سراسری و سایر صفحات خارج از دامنه این تغییر حفظ شده‌اند.

## ساختار رابط

1. **Profile Header**: آواتار، نام کاربری، Bio، وب‌سایت و آمار Maze / Followers / Following.
2. **Owner Actions**: دکمه‌های Edit Profile و Settings.
3. **Visitor Actions**: دکمه Follow / Following و Message غیرفعال تا زمان پیاده‌سازی پیام‌رسانی.
4. **Primary Content Tabs**: Maze Games و Maze Treasuries.
5. **Game Filters**: Finished، Waiting و Live.
6. **Treasury Filters**: Active، Finished و All.
7. **Responsive Content Surface**: شبکه سه‌ستونه دسکتاپ و دو‌ستونه موبایل، همراه Empty State.

MegaMenu از Profile حذف شده است. فرم ویرایش شامل Username، Bio (حداکثر ۱۶۰ نویسه) و Website است. تمام کاربران از آواتار پیش‌فرض محلی `public/css/images/profile/avatar.png` استفاده می‌کنند.

## تفکیک مالک و بازدیدکننده

- `/profile` صفحه مالک حساب جاری است.
- `/profile?user=<UUID>` صفحه پروفایل کاربر دیگر است.
- اگر UUID درخواست‌شده با شناسه حساب جاری یکسان باشد، حالت Owner نمایش داده می‌شود.
- پروفایل عمومی و Follow API در این نسخه به Session معتبر نیاز دارند؛ مهمان Logout همچنان از سیاست Profile Access Gate پیروی می‌کند.
- لینک پروفایل مالک از Settings قابل کپی است.

## Backend و داده

### SQLite Identity Store

به جدول `identity_users` دو ستون افزوده شد:

- `bio TEXT`
- `website_url TEXT`

برای دیتابیس‌های موجود، مهاجرت به‌صورت additive و با بررسی `PRAGMA table_info` انجام می‌شود.

جدول جدید:

```sql
identity_follows (
  follower_id TEXT NOT NULL REFERENCES identity_users(id) ON DELETE CASCADE,
  following_id TEXT NOT NULL REFERENCES identity_users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (follower_id, following_id),
  CHECK (follower_id <> following_id)
)
```

دو Index برای شمارش و جست‌وجوی رابطه‌های follower/following ایجاد می‌شود.

### API

- `GET /api/profiles/:userId` — دریافت پروفایل و شمارنده‌ها؛ نیازمند Session.
- `POST /api/profiles/:userId/follow` — دنبال‌کردن؛ نیازمند Session و Trusted Origin.
- `DELETE /api/profiles/:userId/follow` — لغو دنبال‌کردن؛ نیازمند Session و Trusted Origin.
- `PATCH /api/auth/profile` — اکنون Username، Bio و Website را ذخیره می‌کند؛ آواتار ثابت است و از API ویرایش نمی‌شود.

API پروفایل عمومی، آدرس Wallet را برنمی‌گرداند. Follow تکراری idempotent است و Self-follow رد می‌شود.

## داده‌هایی که هنوز به سرویس موجود متصل نیستند

- تعداد Mazeها فعلاً `null` است و در UI با `—` نمایش داده می‌شود؛ در نسخه مبنا آرشیو دائمی بازی‌های کاربر وجود نداشت.
- تب‌های Maze Games و Maze Treasuries و فیلترهای آن‌ها آماده‌اند، اما تا اتصال Game Archive و Treasury Service، Empty State نشان داده می‌شود؛ محتوای آزمایشی یا شمارنده جعلی ساخته نشده است.
- دکمه Message غیرفعال است، چون Messaging Service در نسخه مبنا وجود ندارد.
- فهرست جزئی Followers/Following، کامنت، لایک و پست‌گذاری در این مرحله پیاده‌سازی نشده‌اند.

## فایل‌های تغییرکرده

- `src/features/profile/ProfilePage.tsx`
- `src/features/profile/profile-page.css`
- `src/platform/identity/identity-types.ts`
- `src/platform/identity/identity-client.ts`
- `src/platform/identity/identity-bootstrap.ts`
- `shared/identity/identity-store.js`
- `shared/identity/identity-routes.js`
- `shared/api-routes.json`
- `server.js`
- `scripts/check-layout.mjs`
- `scripts/check-svg-theme.mjs`
- `tests/identity/profile-social.test.cjs` (جدید)
- `package.json`

## اعتبارسنجی

موفق:

- `npm run check:layout`
- `npm run check:css:duplicates`
- `npm run check:svg-theme`
- `npm run check:platform-contracts`
- Node syntax check برای فایل‌های JS تغییرکرده
- TypeScript transpile/syntax برای چهار فایل TS/TSX تغییرکرده
- شبیه‌سازی SQL با SQLite پایتون: schema، counts، follow، duplicate follow، unfollow و self-follow

محدودیت‌های محیط بررسی:

- `npm run typecheck` اجرا نشد، چون `@types/node` و `vite/client` در `node_modules` نصب نبودند.
- تست‌های Identity مبتنی بر `better-sqlite3` در این محیط اجرا نشدند؛ تست جدید به `test:identity` افزوده شده است تا پس از `npm ci` اجرا شود.
- Vite Build و تست بصری واقعی مرورگر اجرا نشده‌اند.
