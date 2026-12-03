# LUMORA V4 — AI Image Studio

ეს პაკეტი ამატებს ნამდვილ AI სურათების გენერაციას Cloudflare Workers AI-ით.

## რა შედის
- `public/index.html` — LUMORA-ს წინა V3 ფუნქციები + AI Image Studio.
- `src/worker.js` — უსაფრთხო სერვერული endpoint, რომელიც იძახებს Cloudflare Workers AI-ს.
- `wrangler.jsonc` — Cloudflare Worker-ის კონფიგურაცია `AI` binding-ით და static assets-ით.

## უფასო ლიმიტი
Cloudflare Workers AI-ის Free გეგმაზე მოცემულია დღეში 10,000 Neurons უფასო გამოყენება. ლიმიტის ამოწურვისას მოთხოვნები შეჩერდება შემდეგ დღიურ განახლებამდე. დამატებითი მოხმარება შეიძლება ფასიანი გახდეს მხოლოდ Paid გეგმაზე გადასვლის შემთხვევაში. იხილე Cloudflare-ის მიმდინარე ფასები:
https://developers.cloudflare.com/workers-ai/platform/pricing/

სურათის მოდელი: `@cf/black-forest-labs/flux-1-schnell` (4 ნაბიჯი).

## გამოქვეყნება Cloudflare-ზე
ეს პროექტი ჯერ არ არის გამოქვეყნებული. Cloudflare-ის ანგარიშში უნდა აიტვირთოს ეს პროექტი და Workers AI binding უნდა იყოს ჩართული.

თუ Wrangler CLI გამოიყენება:
1. გახსენი ტერმინალი ამ საქაღალდეში.
2. გაუშვი `npx wrangler login`.
3. გაუშვი `npx wrangler deploy`.
4. Cloudflare Dashboard-ში გადაამოწმე Worker → Settings → Bindings → AI binding სახელით `AI`.
5. გახსენი საიტი და შეამოწმე `/api/health`.

**არ ჩასვა API token ან პაროლი HTML ფაილში ან საჯარო კოდში.** Cloudflare-ის AI binding იყენებს Worker-ის სერვერულ უფლებას და API token არ სჭირდება ფრონტენდში.

## არსებული პროექტებისა და მონაცემების შენიშვნა
საიტის მომხმარებლის პროექტები და ატვირთული მედია ინახება იმავე მოწყობილობის ბრაუზერის საცავში. ახალი ვერსიის გამოქვეყნებისას გამოიყენე იგივე Worker მისამართი/დომენი და არ გაასუფთავო browser storage. V3-ის პროექტების/პერსონაჟების სარეზერვო ასლი ცალკე ჩამოტვირთე გამოქვეყნებამდე.
