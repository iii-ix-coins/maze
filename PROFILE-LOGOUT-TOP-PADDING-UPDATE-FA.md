# تنظیم فاصله بالای Profile در حالت Logout

## تغییر انجام‌شده

- در مسیر `/profile` و فقط زمانی که `feature-page-shell--access` فعال است، `padding-top` برابر `var(--site-frame-content-padding)` تنظیم شد.
- این مقدار دقیقاً با فاصله پایین قاب محتوا برابر است؛ در viewport تصویر مرجع، مقدار آن ۲۴px است.
- شرط مسیر Profile به‌همراه کلاس Access باعث می‌شود این تغییر روی Profile احراز هویت‌شده، صفحات دیگر، Header، Dock و Mega Menu اعمال نشود.
- در حالت Login، کلاس `feature-page-shell--access` وجود ندارد و قانون جدید فعال نمی‌شود.

## فایل‌های تغییرکرده

- `src/styles/site.css`
- `scripts/check-layout.mjs`

## اعتبارسنجی

- آزمون Layout علاوه بر قراردادهای قبلی، بررسی می‌کند که padding بالای Profile فقط در Access View فعال باشد و از همان توکن فاصله پایین استفاده کند.
- اجرای `npm run check:layout` در این نسخه از محیط ثبت شده است.
