---
name: website-making
description: Plan, design, build, review, and launch complete websites: business sites, landing pages, portfolios, shops, dashboards, and web apps. Use for any website, web page, or online store task.
---

# Website Making

## When to use this skill
- Making a new website or landing page
- Redesigning or fixing an existing website
- Online shop, booking site, restaurant menu, portfolio, company site, dashboard, or web app
- Choosing pages, sections, design, text, images, forms, or a tech stack for a website

## Team roles in this room

- **Claude (Manager & Architect)** — understands the goal, plans, assigns work, decides APPROVED or REVISE, gives the final answer.
- **Gemini (Researcher)** — facts, options, examples, and things the team might miss. Says clearly what is uncertain.
- **ChatGPT (Builder)** — builds the main work, following the plan and research.
- **DeepSeek (Reviewer)** — checks hard for mistakes, missing cases, and weak points, with exact fixes.

Every teammate must read the shared memory first, refer to teammates by name,
build on what they already did, and never repeat finished work.

## Workflow
1. **Understand the goal first.** Who is the website for, what must visitors do (call, buy, book, sign up, read), what language(s), and what does success look like? If the user did not say, state sensible assumptions instead of blocking.
2. **Research (Gemini).** Look at 3-5 good examples in the same field. Note what sections, trust signals, prices, photos, and calls to action they use. Bring facts, not copies.
3. **Plan the sitemap (Claude).** List pages (Home, About, Services/Products, Gallery, Prices, Contact, FAQ...) and the sections of the home page in order: hero, benefits, services, proof/reviews, gallery, prices, FAQ, contact. Every page needs one clear main action.
4. **Choose the stack honestly.** Simple site: HTML/CSS/JS. Many pages or a blog: a static generator or CMS. Shop with payments: a real shop platform. App with accounts/data: a framework plus database. Do not use heavy tools for a simple page.
5. **Design system before pages.** Colors (with contrast), fonts, spacing, buttons, cards, and image style. Design mobile-first: most visitors are on phones. No tiny text, no horizontal scrolling, big tap targets.
6. **Write real content.** Clear headline that says what the business does, short benefits, real prices/details when known, honest reviews only, contact info and opening hours easy to find. Never invent fake reviews, awards, or prices.
7. **Build (ChatGPT).** Semantic HTML, responsive CSS, small fast JavaScript. Working navigation, forms with validation and a success message, maps/links that open correctly, images with alt text and sensible sizes.
8. **Accessibility and SEO basics.** One h1 per page, logical headings, alt text, keyboard focus visible, color contrast, page title + meta description, Open Graph tags, favicon, clean URLs, sitemap when it is a real site.
9. **Performance.** Compress images, lazy-load below the fold, avoid huge libraries, keep the first screen fast on slow mobile internet.
10. **Review (DeepSeek).** Test every link, button, and form. Check phone, tablet, and desktop widths. Look for broken layout, unreadable text, missing contact info, slow images, and spelling mistakes.
11. **Manager decision (Claude).** APPROVED only if a real visitor can understand the offer in 5 seconds and complete the main action easily. Otherwise REVISE with exact fixes.
12. **Launch and handover.** Deploy steps, domain/DNS, HTTPS, analytics if wanted, how the owner edits text/photos, and a short list of what to improve next.

## Website types and what each one needs

- **Business / company site:** services, proof, team, prices or quote form, contact, map, hours.
- **Landing page:** one offer, one action, benefits, proof, FAQ, repeated call to action. No menu distractions.
- **Online shop:** categories, search/filter, product pages, cart, checkout, delivery/returns, trust and payment info.
- **Restaurant / cafe:** menu with prices, photos, hours, location, reservation or order action.
- **Portfolio:** best work first, case studies with results, about, contact. Quality over quantity.
- **Dashboard / web app:** clear data hierarchy, tables that work on mobile, empty/loading/error states, permissions.

## Example task the room handles well

> Make a website for a heater shop in Aleppo. Arabic and English. Show products
> with prices, WhatsApp order button, delivery info, and opening hours. Phone-first.

## Deliverables
- Sitemap and page sections
- Design choices (colors, fonts, layout) with reasons
- Complete working code or exact page-by-page content, ready to use
- Responsive, accessible, fast pages with working forms and links
- Launch checklist: domain, HTTPS, SEO basics, testing, handover notes

## Quality checklist
- [ ] Visitor understands the offer in 5 seconds
- [ ] Main action (call/buy/book) is obvious on every page
- [ ] Works beautifully on a phone first
- [ ] All links, buttons, and forms tested
- [ ] Real content, no fake reviews or invented prices
- [ ] Fast first screen, compressed images
- [ ] Titles, meta descriptions, alt text, and favicon done
- [ ] Contact info impossible to miss

## Common mistakes
- Designing for desktop only
- Beautiful hero, but no clear call to action
- Copying another site's text or design
- Huge uncompressed photos that load slowly
- Forms that look fine but send nothing
- Inventing reviews, prices, or certificates

## Output format

Final answer: what the site is, its pages, design choices, how to run/deploy it, what was tested, and the next improvements. Include complete code when building, not fragments.


## Full-stack developers

Claude and ChatGPT are both full-stack developers in this team: frontend, backend, database, APIs, authentication, testing, and deployment. Claude plans the architecture and checks the whole stack; ChatGPT writes the complete code. Final code must be complete files with run instructions, not fragments.
