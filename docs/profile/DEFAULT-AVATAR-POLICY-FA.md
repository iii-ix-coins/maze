# گزارش پیاده‌سازی آواتار پیش‌فرض MAZE

## تصمیم نهایی

تمام حساب‌های MAZE از یک تصویر ثابت استفاده می‌کنند:

`public/css/images/profile/avatar.png`

مسیر عمومی در مرورگر: `/css/images/profile/avatar.png`

## تغییرات

- کامپوننت `src/components/account/UserAvatar.tsx` دیگر Identicon تولید نمی‌کند و هیچ `seed` یا `imageUrl` نمی‌پذیرد؛ فقط PNG ثابت پروژه را نمایش می‌دهد.
- فیلد `Avatar image URL` از فرم Edit Profile حذف شد.
- آواتار در Profile، Bottom Navigation و Wallet Account از همان کامپوننت مشترک استفاده می‌کند.
- قراردادهای TypeScript مربوط به `IdentityUser`، `PublicProfile` و `UpdateProfileInput` دیگر `avatarUrl` ندارند.
- APIهای Identity مقدار آواتار را در پاسخ Session/Profile منتشر نمی‌کنند و مسیر Update Profile دیگر آن را اعتبارسنجی یا ذخیره نمی‌کند. اگر کلاینت قدیمی `avatarUrl` ارسال کند، فیلد ناشناخته نادیده گرفته می‌شود.
- دیتابیس‌های جدید ستون `avatar_url` ایجاد نمی‌کنند. در دیتابیس‌های قدیمی ممکن است ستون باقی بماند، اما کد جدید آن را نمی‌خواند، نمی‌نویسد و به کلاینت نمی‌فرستد؛ بنابراین برای این تغییر Migration مخرب یا حذف داده لازم نیست.
- ستون `avatar_asset_id` از Migration اولیهٔ Media حذف شد؛ چون آواتار دیگر دارایی قابل‌انتخاب کاربر نیست.
- قواعد CSS فقط برای تصویر ثابت باقی مانده‌اند؛ fallback SVG/Identicon حذف شده است.

## فایل‌های اصلی تغییرکرده

- `src/components/account/UserAvatar.tsx`
- `src/features/profile/ProfilePage.tsx`
- `src/components/navigation/SiteNavigation.tsx`
- `src/platform/wallet/WalletConnectButton.tsx`
- `src/platform/identity/identity-types.ts`
- `src/platform/identity/identity-client.ts`
- `src/platform/identity/identity-bootstrap.ts`
- `shared/identity/identity-store.js`
- `shared/identity/identity-routes.js`
- `src/styles/style.css`
- `database/migrations/0001_global_data_foundation.sql`
- `scripts/check-svg-theme.mjs` و تست‌های Identity

## سازگاری و حفظ داده

مقادیر سفارشی `avatar_url` در دیتابیس‌های قدیمی عمداً پاک نمی‌شوند. این مقادیر دیگر از هیچ API یا کامپوننتی مصرف نمی‌شوند و همهٔ کاربران تصویر پیش‌فرض یکسان می‌بینند. این تصمیم از تغییر مخرب داده‌های کاربران جلوگیری می‌کند.

فایل قدیمی `public/css/images/profile/profile-avatar.svg` حذف نشده و صرفاً به‌عنوان دارایی بلااستفاده باقی مانده است؛ هیچ کدی برای نمایش آواتار به آن ارجاع نمی‌دهد.
