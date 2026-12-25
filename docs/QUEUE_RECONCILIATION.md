# Queue decisions · December 25, 2026 UTC

Local simulation using production queue metadata. No live application status or new eligibility was inferred. Rejections apply to the suggested replacement or new lead only. A remaining alert still needs the live delivery safeguards and a separate decision.

## Reconciliation summary

| Queue | Before | Proposed | Retained |
|---|---:|---|---:|
| URLs | 199 | Reject 124 replacement proposals | 75 across 45 programs |
| Alerts | 20 | Dismiss 5 superseded records | 15 |
| Research | 26 | Link and reject 7 duplicate leads and reject 17 out of scope | 2 |

The review inbox also has 55 independent source checks in the local simulation. The total falls from 300 to 147. Monitoring separately includes pages whose only action is already represented by a URL or alert row.

The [staged SQL](../scripts/reconcile-queues-2026-12.sql) is a one-time data change, separate from schema migrations. Re-run the simulation with current data before applying. Changed records can make the actual counts differ. This plan never approves a URL, sends a notification, publishes a program or changes a delivery rule.

## Alerts

Of the 15 retained, three require scheduled eligibility checks and twelve are held for source or catalog review. A scheduled path does not guarantee that a notification will be sent.

|Program | Detected | Latest signal | Proposed decision |
|---|---|---|---|
| acm-w-research-conference-scholarships | 2026-12-24 | Dates updated | Review deadline · deadline · Immediate delivery held |
| acm-w-research-conference-scholarships | 2026-12-18 | Dates updated | Dismiss older deadline |
| acm-w-research-conference-scholarships | 2026-11-27 | Dates updated | Dismiss older deadline |
| amazon-future-engineer-scholarship | 2026-11-05 | Application opened | Review opening · open · delivery disabled · Immediate delivery held |
| codepath-career-ready-courses | 2026-12-21 | Application opened | Review opening · open · Immediate delivery held |
| codepath-career-ready-courses | 2026-11-23 | Application opened | Dismiss older opening |
| develop-for-good-student-projects | 2026-11-30 | Application form needs verification | Review opening · watching · Immediate delivery held |
| headstart-fellowship-watch | 2026-12-05 | Verified application form | Dismiss older opening |
| microsoft-explore-watch | 2026-12-02 | Exact posting needed | Review opening · watching · Scheduled path only |
| mlh-open-source-fellowship | 2026-10-24 | Source conflicts with recent audit | Review opening · needs_review · delivery disabled · Immediate delivery held |
| mlh-open-source-fellowship | 2026-08-22 | Source conflicts with recent audit | Dismiss older opening |
| mlh-web3-engineering-fellowship | 2026-08-22 | Source conflicts with recent audit | Review opening · needs_review · delivery disabled · Immediate delivery held |
| mlt-ascend-career-accelerator-2027 | 2026-11-12 | Application opened | Review opening · open · Scheduled path only |
| mlt-career-prep | 2026-11-05 | Deadline passed | Review opening · watching · Immediate delivery held |
| perella-weinberg-advisory-prep-program | 2026-10-05 | Deadline passed | Review opening · watching · Immediate delivery held |
| seo-tech-developer-core | 2026-12-12 | Dates updated | Review opening · opening_soon · Immediate delivery held |
| seo-tech-developer-first-year-academy | 2026-12-12 | Application opened | Review opening · open · Scheduled path only |
| standard-chartered-spring-insight-2027-us | 2026-11-12 | Dates updated | Review opening · opening_soon · Immediate delivery held |
| virtu-womens-winternship-watch | 2026-10-19 | Needs follow-up | Review opening · needs_review · Immediate delivery held |
| weiss-underclassmen-fellowship | 2026-10-05 | Exact posting needed | Review opening · needs_review · Immediate delivery held |

## Research

| Organization | Lead | Proposed decision |
|---|---|---|
| Adobe | Adobe Digital Academy | Already in the library with an enabled source at this exact URL. Duplicate lead only. adobe-digital-academy |
| Alumni Ventures | Venture Fellow Program | Already in the library with an enabled source at this exact URL. Duplicate lead only. alumni-ventures-venture-fellow-2027 |
| Anthropic | Claude Frontier Academy: $100M to train 10,000 engineers \ Anthropic | Keep for participant and project verification |
| Apple | Swift Student Challenge 2027 | Already in the library with an enabled source at this exact URL. Duplicate lead only. apple-swift-student-challenge-2027 |
| Dorm Room Fund | Investment Partner Program | Already in the library with an enabled source at this exact URL. Duplicate lead only. dorm-room-fund-investment-partner |
| Google | Google.org Impact Challenge: AI for Government Innovation | Funding for organizations or training providers. No participant intake established.  |
| Gumloop | Reseller and Educator Partnership - Billing/Credits - Gumloop | Vendor, reseller or partner directory. No selective participant experience established.  |
| Gumloop | Gumloop | Vendor, reseller or partner directory. No selective participant experience established.  |
| Gumloop | Learning Cohorts / Gumloop | Keep for participant and project verification |
| Lime Connect | Lime Connect Fellowship Program | Already in the library with an enabled source at this exact URL. Duplicate lead only. lime-connect-fellowship |
| Microsoft | Building Community-First AI Infrastructure - Microsoft On the Issues | Policy, research report or regional overview. No specific participant opportunity established.  |
| NYCEDC | International Business in NYC / NYCEDC | Policy, research report or regional overview. No specific participant opportunity established.  |
| NYCEDC | AI in NYC / NYCEDC | Policy, research report or regional overview. No specific participant opportunity established.  |
| OpenAI | OpenAI Partner Network / OpenAI | Vendor, reseller or partner directory. No selective participant experience established.  |
| OpenAI | Introducing the ChatGPT for small business program / OpenAI | Business-owner training or adoption initiative. No participant deployment role identified.  |
| OpenAI | Helping 1,000 small businesses build with AI / OpenAI | Business-owner training or adoption initiative. No participant deployment role identified.  |
| Pear VC | Pear Fellows | Already in the library with an enabled source at this exact URL. Duplicate lead only. pear-fellows |
| Pear VC | Pear Prime 2027 | Already in the library with an enabled source at this exact URL. Duplicate lead only. pear-prime-2027 |
| Relevance AI | AI Agents - Build and Recruit Autonomous AI Agents / Relevance AI | Vendor, reseller or partner directory. No selective participant experience established.  |
| Relevance AI | Partner Directory / Relevance AI | Vendor, reseller or partner directory. No selective participant experience established.  |
| Relevance AI | Relevance AI Partners - Find Expert AI Implementation Partners | Vendor, reseller or partner directory. No selective participant experience established.  |
| Tech:NYC | AI ADOPTION REPORT / Discover AI Insights – Act Now — Decoded Futures | Policy, research report or regional overview. No specific participant opportunity established.  |
| Tech:NYC | Decoded Futures | Organization homepage. A specific volunteer program is already tracked separately.  |
| US Economic Development Administration | AI Upskill Accelerator Pilot Program / U.S. Economic Development Administration | Funding for organizations or training providers. No participant intake established.  |
| US Economic Development Administration | EDA launches innovative SI Upskill Accelerator Pilot Program / U.S. Economic Development Administration | Funding for organizations or training providers. No participant intake established.  |
| US Economic Development Administration | EDA launches innovative AI Upskill Accelerator Pilot Program / U.S. Economic Development Administration | Funding for organizations or training providers. No participant intake established.  |

## URL candidates

Rows marked “Keep for comparison” stay in Review. All other rows include the reason for rejecting that replacement.

Record IDs identify the proposals in D1. Links and query parameters are excluded to avoid copying session identifiers. A retained proposal needs the official page, audience and cycle checked before replacement.

| Program | Candidate title | Record ID | Proposed decision |
|---|---|---|---|
| 3percentclub-ai-architect-winter-2027 | 3percentclub · Free AI classes in NYC + online | 6ed2ea8a-8db1-47d9-8eed-416907467c96 | General careers, event, jobs or organization index would replace a more specific program source. |
| 3percentclub-ai-architect-winter-2027 | About · Our story, team, and mission · 3percentclub | 249380ee-ccec-42e3-bdc6-3cf6b9fd8cd6 | General careers, event, jobs or organization index would replace a more specific program source. |
| 3percentclub-ai-architect-winter-2027 | Fall 2026 Calendar · 3percentclub | 8f0ad91d-c7e9-4897-bda3-3cbdcf3c5d4d | Earlier cycle than the monitored intake. Keep the historical record only. |
| 3percentclub-ai-architect-winter-2027 | 3percentclub Programs · Winter 2027 Fellowship | 29d17b1f-abf6-456e-857a-c8a89c3a7935 | Keep for comparison |
| akuna-trading-sneak-peek-2027 | Internships / Akuna Capital | 86fe5b7c-d206-4a8f-b700-0881b3b82c09 | General careers, event, jobs or organization index would replace a more specific program source. |
| akuna-trading-sneak-peek-2027 | Careers / Akuna Capital | 0dc42938-f5c2-432a-ab4c-62d93c95db90 | General careers, event, jobs or organization index would replace a more specific program source. |
| akuna-trading-sneak-peek-2027 | Akuna Capital | 0580c2fa-40dc-4ea9-86f1-a901690162d4 | Keep for comparison |
| bain-capital-investors-of-tomorrow | 2028 Summer Analyst, Path into Private Equity | d7e0f895-c128-4edb-87ff-330a4393f9f1 | Different role, employer, program, track or participant audience. |
| bain-capital-investors-of-tomorrow | Bain Capital Investors of Tomorrow Summit - January 2024 | 7c3286ff-c262-4b65-967e-a0d1e18a4c55 | Earlier cycle than the monitored intake. Keep the historical record only. |
| bain-capital-investors-of-tomorrow | 2027 Credit Summer Analyst - Myworkdayjobs.com | 4f6c6d1e-1ed2-4bc0-8bce-4bdd28cffbba | Different role, employer, program, track or participant audience. |
| bain-capital-investors-of-tomorrow | Bain Capital Investors of Tomorrow - Dec 2025 & Jan 2026 | 56f25354-48fe-40eb-91ed-89a158b66956 | Earlier cycle than the monitored intake. Keep the historical record only. |
| bain-capital-investors-of-tomorrow | Bain Capital Investors of Tomorrow - Dec 2024 & Jan 2025 | c1f499b4-45b6-498a-91f8-6d8893f627ed | Earlier cycle than the monitored intake. Keep the historical record only. |
| bain-capital-investors-of-tomorrow | Bain Capital Investors of Tomorrow - Dec 2025 & Jan 2026 | 0cbc0740-4114-4ec6-840f-b35f060c56c8 | Earlier cycle than the monitored intake. Keep the historical record only. |
| bank-of-america-student-leaders | FAQs for Bank of America Student Leaders | a2db95e2-7b8e-4f1f-9989-cecc2388d47f | Keep for comparison |
| bank-of-america-student-leaders | Bank of America Student Leaders®: Internship Program | 29a2abc1-b433-4e72-b86b-f013915cc437 | Keep for comparison |
| basta-code2career | Basta SWEP Code2Career Challenge — BASTA | 22acb1ff-2b42-434b-afb9-aae32cb3309c | Keep for comparison |
| break-through-tech-ai-program | AI Program Admissions – Break Through Tech -- Admissions | bacf1c88-c39c-4593-a207-eaa12ff8f20f | Keep for comparison |
| break-through-tech-ai-program | AI Program - Break Through Tech | 49d30e62-aa9d-4d4d-8673-9da806023e1b | Keep for comparison |
| capital-one-students-grads-event-feed | Students & Grads Virtual Event: Learn About Capital One's 2025 Programs & Recruiter Q&A / Eightfold | c7ae9ed0-660c-48c1-8df7-3e45955e1c96 | Earlier cycle than the monitored intake. Keep the historical record only. |
| capital-one-students-grads-event-feed | Students & Grads Virtual Event: Learn About Capital One's 2025 Analyst Programs & Recruiter Q&A / Eightfold | 40a22490-c456-4dc3-b2d3-6d36ca6f5961 | Earlier cycle than the monitored intake. Keep the historical record only. |
| capital-one-students-grads-event-feed | Students & Grads Virtual event: Learn About Capital One’s Analyst Programs + Recruiter and Associate Q&A / Eightfold | b58da6e7-06a0-4e42-a5d4-df9b0fd11c73 | Keep for comparison |
| capital-one-students-grads-event-feed | Capital One / Product Summit / Summer 2026 | 3032e09a-db67-4003-8093-5a2a68a2ae61 | Earlier cycle than the monitored intake. Keep the historical record only. |
| capital-one-students-grads-event-feed | Students & Grads Virtual Event: Learn About Capital One's 2025 Programs & Recruiter Q&A / Eightfold | 8399899d-a220-4163-a6da-ac42b8400175 | Earlier cycle than the monitored intake. Keep the historical record only. |
| capital-one-students-grads-event-feed | Students & Grads Virtual Event: Programs Overview + Capital One Recruiter and Associate Q&A / Eightfold | 47d6172c-2445-43c6-9d02-d0447be1254b | Keep for comparison |
| citadel-datathon-watch | Apply for The Women’s Datathon - Citadel | 09ae96ee-97ca-4b6e-b9f6-55153ea516d4 | Different role, employer, program, track or participant audience. |
| citadel-trading-invitational-watch | Programs & Events - Citadel | 0adf824f-88fe-4da3-a756-097cfbc902d2 | Keep for comparison |
| citadel-trading-invitational-watch | Programs & Events - Citadel | d944373f-2715-49a9-b7e4-a6fe687ce0a4 | General careers, event, jobs or organization index would replace a more specific program source. |
| citadel-womens-datathon-2027 | Apply for The Women’s Datathon - Citadel | 43d9fcc7-3a6f-4238-8fcd-ed02dd47d2ca | Already monitored or a tracking or host variant of the monitored page. |
| citadel-womens-datathon-2027 | Apply for The Women’s Datathon - Citadel | fcc586f9-3a3b-4c50-a72a-a41b21217662 | Keep for comparison |
| citadel-womens-datathon-2027 | Datathons / Citadel | e43040e5-022f-4757-ae86-fb75208d771e | General careers, event, jobs or organization index would replace a more specific program source. |
| citi-early-identification | Director, Venture Investing – Citi Ventures / Citi Careers | 5b1712b1-1033-47c4-b78b-11aa8876ec04 | Different role, employer, program, track or participant audience. |
| citi-early-identification | Find a Citi Event / Early Career Events & Recruiting | 0261d56f-6322-4ebe-b0ea-06f2b08139f9 | General careers, event, jobs or organization index would replace a more specific program source. |
| citi-early-identification | Careers in Gray, Tennessee (TN) at Citi | ba921d0d-574d-45f3-9f74-c568223624ec | Different role, employer, program, track or participant audience. |
| citi-early-identification | Find a Citi Event / Early Career Events & Recruiting | bb956eea-cb1d-437d-b2f8-038904215dd5 | Keep for comparison |
| citi-early-identification | Services Controls: Kenya Site Lead- Senior Vice President / Citi Careers | 5e9d5440-1296-4961-aef8-6eaa1ac96749 | Different role, employer, program, track or participant audience. |
| claude-corps-2027 | Claude Corps Host Organization Application | 969a4a21-bba9-49bc-b0f6-3f14056ff7b5 | Different role, employer, program, track or participant audience. |
| claude-corps-2027 | Claude Corps fellows FAQ \ Anthropic | f274adcb-b132-40d3-bedd-8cb876c17b98 | Keep for comparison |
| claude-corps-2027 | Claude Corps \ Anthropic | 140bfb1d-3248-43c1-a873-78daad74b91a | Keep for comparison |
| claude-corps-2027 | CodePath Claude Corps | 6b114d1a-54ab-4cdf-a246-77fd04063834 | Keep for comparison |
| cme-software-engineering-fellowship-2027 | Careers - Myworkdayjobs.com | c3132354-87b6-43d4-882a-83788158c9f6 | General careers, event, jobs or organization index would replace a more specific program source. |
| cme-software-engineering-fellowship-2027 | Software Engineering Internship - Summer 2027 | f43cbc2b-f141-438b-aaec-feed1c8125ba | Different role, employer, program, track or participant audience. |
| codepath-career-ready-courses | Web Development / CodePath | 170a5c5c-8234-4ada-9f03-2f3ae8d38feb | Keep for comparison |
| codepath-career-ready-courses | Applied AI Engineering / CodePath | 61a1bd44-6c98-4a86-8bce-48f743beeb78 | Keep for comparison |
| codepath-career-ready-courses | Cybersecurity / CodePath | 4f5f5184-67b2-4bb6-b11d-ff830584c5b7 | Keep for comparison |
| deutsche-bank-fic-nyc-2028 | Deutsche Bank / Deutsche Bank Graduate Program - Investment Bank: Fixed Income & Currencies - New York 2027 Yello Enterprise | 65958eb8-d78c-4cfc-97c7-35427281a58e | Different role, employer, program, track or participant audience. |
| deutsche-bank-fic-nyc-2028 | Deutsche Bank / Deutsche Bank Internship Programme – Investment Bank: Fixed Income and Currencies - London - 2027 Yello Enterprise | 98e46111-ee29-4346-bb4b-3bc4e2b5251d | Different role, employer, program, track or participant audience. |
| deutsche-bank-fic-nyc-2028 | Deutsche Bank / Jobs and Careers Yello Enterprise | 88ad0472-0d36-466a-bafb-2d89e6c0fcea | General careers, event, jobs or organization index would replace a more specific program source. |
| develop-for-good-student-projects | Helping Hands Community - Develop for Good | a97ed7d9-d64f-4d33-9413-4f345131a59d | Different role, employer, program, track or participant audience. |
| five-rings-link-2027 | Jobs at Five Rings LLC - Careers | 8d089a8b-fba1-4da1-a2ec-4e61838883ab | Error, malformed path or session-specific link. Do not use as a canonical source. |
| five-rings-link-2027 | Jobs at Five Rings LLC - Careers | e2bafac0-05ae-43ac-9c5a-d63b164ed713 | General careers, event, jobs or organization index would replace a more specific program source. |
| five-rings-link-2027 | Job Search - Five Rings | 1af8e0b3-197e-4031-b37a-4eae1dcbc5fc | General careers, event, jobs or organization index would replace a more specific program source. |
| five-rings-qt-connect-2027-eu-uk | Jobs at Five Rings LLC - Careers | d0adf746-0c44-4f9d-a04b-2c787c3433a9 | General careers, event, jobs or organization index would replace a more specific program source. |
| five-rings-qt-connect-2027-eu-uk | Job Application for QT Connect 2027 - US at Five Rings LLC - Careers | a8d8ba66-b230-47ee-a0b7-ef94d1b88ead | Different location or cohort. Keep the regional application pages separate. |
| five-rings-qt-connect-2027-us | Job Application for QT Connect 2027 - EU/UK at Five Rings LLC - Careers | 4893d976-5936-491a-b3f5-7264fb734938 | Different location or cohort. Keep the regional application pages separate. |
| five-rings-qt-connect-2027-us | Jobs at Five Rings LLC - Careers | 3c9962de-8598-491e-9d2a-27f861595fde | General careers, event, jobs or organization index would replace a more specific program source. |
| five-rings-qt-connect-2027-us | Job Search - Five Rings | 9c9e8fe7-40a9-4702-ad4b-8a361dd1fee7 | General careers, event, jobs or organization index would replace a more specific program source. |
| five-rings-qt-connect-2027-us | Jobs at Five Rings LLC - Careers | 3d0b083d-261c-46bf-b990-b0350598d36a | Error, malformed path or session-specific link. Do not use as a canonical source. |
| goldman-sachs-student-event-feed | 2026 Emerging Leaders Series - Candidates | a809c084-c112-4f50-8474-b51085446b1b | Keep for comparison |
| google-summer-of-code | Program Details / Google Summer of Code | dcf70143-88df-46fc-bbd8-e72f3b5c3d48 | Keep for comparison |
| google-summer-of-code | Google Summer of Code Timeline  /  Google for Developers | eeab6dfe-8ea7-49e1-908f-c2b6faf89603 | Already monitored or a tracking or host variant of the monitored page. |
| grok-campus-lead-spring-2027 | Grok University | bd5f9c3f-d0da-4060-8b37-d1eb3da5f535 | General careers, event, jobs or organization index would replace a more specific program source. |
| grok-campus-lead-spring-2027 | Grok for Students / Grok | 47602dec-bff2-46d5-98b5-a249b51b1dcd | General careers, event, jobs or organization index would replace a more specific program source. |
| hack-diversity-fellowship-watch | Unlocking Hidden Tech Talent Through Fellowship Based Pathways | 94a7e631-6ed8-42e7-812f-9ecc1d6ebafb | Informational article or supporting documentation, not a substitute for the monitored application page. |
| hack-diversity-fellowship-watch | Hack Diversity | 8cd8b871-d728-47f5-8b99-cfaf8c0e3fa0 | Keep for comparison |
| hack-diversity-fellowship-watch | Hack Diversity | d9c2a247-7014-4e95-82db-4ee50392631f | Already monitored or a tracking or host variant of the monitored page. |
| hack-diversity-fellowship-watch | How Fellowship Models Are Reshaping Entry Level Tech Careers | ec08b7e8-c690-4d4a-8fc6-33d34def5f04 | Informational article or supporting documentation, not a substitute for the monitored application page. |
| hack-diversity-fellowship-watch | Unlocking Hidden Tech Talent Through Fellowship Based Pathways | 364808f4-4c33-4617-9714-41626077278d | Informational article or supporting documentation, not a substitute for the monitored application page. |
| hack-diversity-fellowship-watch | Developing Future AI Engineers Through Fellowship Models | fbc87ad0-6b64-4313-a440-8991a367ad09 | Informational article or supporting documentation, not a substitute for the monitored application page. |
| hackny-public-interest-lab | hackNY | 1e9c2103-e6e2-448d-8cf6-f11e970af377 | Keep for comparison |
| hackny-public-interest-lab | hackNY | 20b3877c-0fc6-4c59-ad47-8318b7a94a96 | General careers, event, jobs or organization index would replace a more specific program source. |
| headstart-fellowship-watch | HeadStart Fellowship / FAQ | 2a061cf5-d6e9-437f-b3b7-618c257015ef | Informational article or supporting documentation, not a substitute for the monitored application page. |
| hrt-explore-hrt-us | Careers / Hudson River Trading | cf0de63d-a9cb-477f-bf46-6b3c185766d8 | General careers, event, jobs or organization index would replace a more specific program source. |
| hrt-explore-hrt-us | Student Opportunities / Hudson River Trading | 62e9c9ac-2f9f-45c3-8fbf-98b3c5d3f81a | Keep for comparison |
| hrt-explore-hrt-us | Explore HRT / Hudson River Trading | 6cfc2bb3-2cc5-473e-a66e-89f57a9c93ef | Already monitored or a tracking or host variant of the monitored page. |
| hrt-explore-hrt-us | Explore HRT / Hudson River Trading | 0da6ebcf-fb70-4ff4-9668-deb098d48a37 | Already monitored or a tracking or host variant of the monitored page. |
| imc-launchpad-us | 2027 Launchpad Software Engineer Program / IMC Trading | 634852e5-8f23-460b-b4b5-e2f58d17525c | Keep for comparison |
| imc-launchpad-us | 2027 Launchpad Quant Trading Program / IMC Trading | 5619047a-ada5-44f7-bfcb-5999a7c55cb0 | Keep for comparison |
| imc-launchpad-us | Students and Graduates Overview US / IMC Trading | 2b9aa46a-10a3-4aba-b4a7-8f178e345cbb | General careers, event, jobs or organization index would replace a more specific program source. |
| imc-launchpad-us | Launchpad - Trading and Quant Research / IMC Trading | e7d9566b-2f42-4959-93fc-2a6fa0cf2d2e | Keep for comparison |
| imc-launchpad-us | Launchpad - Software Engineering / IMC Trading | a29326c4-26b4-4e86-9272-3e8ad4e2a4ea | Keep for comparison |
| jane-street-bridge-watch | Programs and Events :: Jane Street | ce7cd8ca-b0ab-4150-bf0e-3a7a09bc6992 | General careers, event, jobs or organization index would replace a more specific program source. |
| jane-street-bridge-watch | Apply Bridge, London :: Jane Street | 1412dda8-9277-4a56-95ed-8c6b11f84e7a | Keep for comparison |
| jane-street-focus-watch | Apply FOCUS SFI :: Jane Street | 9115ee54-a334-47ec-b1ad-7ddf7b85ffd1 | Keep for comparison |
| jane-street-focus-watch | Apply FOCUS NYC :: Jane Street | ccde4548-1afd-4b29-a9a0-1396f6ac5bb2 | Keep for comparison |
| jane-street-fttp-2027-hkg | Programs and Events :: Jane Street | 391c2177-68da-4456-80ed-6f04e201c5a9 | General careers, event, jobs or organization index would replace a more specific program source. |
| jane-street-fttp-2027-hkg | FTTP :: Jane Street | 8f35ceb6-9e63-48c7-ac2d-b49be4522238 | Keep for comparison |
| jane-street-fttp-2027-ldn | Programs and Events :: Jane Street | d696bee8-9392-494c-acff-ce57cd27906c | General careers, event, jobs or organization index would replace a more specific program source. |
| jane-street-fttp-2027-ldn | FTTP :: Jane Street | f0f5fe6f-94b8-4fdd-a1ad-dbd2318ee093 | Keep for comparison |
| jane-street-fttp-watch | Programs and Events :: Jane Street | ab3e27fd-0c0b-4709-802b-ca95e40df597 | General careers, event, jobs or organization index would replace a more specific program source. |
| jane-street-fttp-watch | FTTP :: Jane Street | 04662449-e8cf-4aaa-b670-1654338ac39d | Keep for comparison |
| jane-street-in-focus-watch | Programs and Events :: Jane Street | 6f55f545-0eae-4a91-9297-35a6e899d207 | General careers, event, jobs or organization index would replace a more specific program source. |
| jane-street-in-focus-watch | Programs and Events :: Jane Street | 94ce6af0-16de-40f3-9f33-d38a76b2c755 | General careers, event, jobs or organization index would replace a more specific program source. |
| jane-street-in-focus-watch | Programs and Events :: Jane Street | 570e7e23-7e84-4837-8b03-5d999fb17b5a | General careers, event, jobs or organization index would replace a more specific program source. |
| jane-street-in-focus-watch | Programs and Events :: Jane Street | e0e444d0-f09f-44a6-947c-193acd980d6e | General careers, event, jobs or organization index would replace a more specific program source. |
| jane-street-in-focus-watch | Programs and Events :: Jane Street | 10898a4e-b2c8-4e31-8051-2999ced7b534 | General careers, event, jobs or organization index would replace a more specific program source. |
| jane-street-insight-watch | Programs and Events :: Jane Street | b9548207-419c-4ab4-aa61-c23033528661 | General careers, event, jobs or organization index would replace a more specific program source. |
| jane-street-insight-watch | Apply INSIGHT London :: Jane Street | eaa1023b-0ec6-43c3-a737-aad23c9b6430 | Keep for comparison |
| jpmorgan-code-for-good | Tech for Social Good Hackathons / JPMorgan Chase & Co. | e51243e3-2419-4524-9c9a-49ff00a1b7dc | Keep for comparison |
| kleiner-perkins-fellows | 2027 Kleiner Perkins Engineering Fellow (Physical AI) @ Kleiner Perkins | 4a62e482-c340-4400-b099-fe170c09ace8 | Different role, employer, program, track or participant audience. |
| kleiner-perkins-fellows | Kleiner Perkins Jobs | 9c271919-4117-4c38-97a2-f8f67af07980 | General careers, event, jobs or organization index would replace a more specific program source. |
| kleiner-perkins-fellows | 2027 Kleiner Perkins Engineering Fellow @ Kleiner Perkins | 5c4a91cb-f7b3-44a3-9120-9a3707aa6409 | Keep for comparison |
| kleiner-perkins-physical-ai-2027 | 2027 Kleiner Perkins Engineering Fellow @ Kleiner Perkins | 8fa9684f-533d-459c-9853-bc898f74f416 | Different role, employer, program, track or participant audience. |
| kleiner-perkins-physical-ai-2027 | Kleiner Perkins Jobs | 22f38232-3326-478a-87e8-c29e723548bb | General careers, event, jobs or organization index would replace a more specific program source. |
| lfx-cncf-mentorship | Mentorship | 511acd16-a2e7-40a4-b7da-f69e8eb62e2a | Keep for comparison |
| lfx-cncf-mentorship | Mentorship | 00c60bdd-cc89-433c-a4d3-b0d1c3576ede | Keep for comparison |
| lfx-cncf-mentorship | Mentorship | 00f40edd-a0a2-44bd-ba48-64174d53e33b | Error, malformed path or session-specific link. Do not use as a canonical source. |
| linkedin-first-play | Immortal Game recrute pour des postes de AI Engineer Intern (Paris, Île-de-France, France) / LinkedIn | 222b63da-347e-4915-bddc-0d1a2f074c34 | Different role, employer, program, track or participant audience. |
| madrona-maternal-family-ai-challenge-2027 | Madrona | ba433802-8629-4cf9-8b42-7b94bf2723fe | General careers, event, jobs or organization index would replace a more specific program source. |
| madrona-maternal-family-ai-challenge-2027 | Introducing the 2026 Intelligent Applications 40 | 14553898-9405-4187-b4ba-7a8de7f351c3 | Different role, employer, program, track or participant audience. |
| madrona-maternal-family-ai-challenge-2027 | Innovate.AI – Announcing Our Investment in Envisagenics | 2827dd47-5699-4415-96c2-cfee814457e5 | Keep for comparison |
| microsoft-discovery-program | University virtual events / Microsoft Careers | 48b64e6d-2755-4c78-91ad-ab22b3898b5f | General careers, event, jobs or organization index would replace a more specific program source. |
| microsoft-explore-watch | University virtual events / Microsoft Careers | 0258c77d-c8b1-4da7-ab61-88f089553fc9 | General careers, event, jobs or organization index would replace a more specific program source. |
| mlh-open-source-fellowship | Learn by Doing / MLH Fellowship | d8223d0a-a067-455d-9ef6-c53c47c4b3d2 | General careers, event, jobs or organization index would replace a more specific program source. |
| mlh-open-source-fellowship | MLH x Transcend Commit Fellowship / MLH Fellowship | 2c21845c-d6d3-46df-bdb2-5c45b54915e4 | Different role, employer, program, track or participant audience. |
| mlh-open-source-fellowship | Production Engineering (Site Reliability) / MLH Fellowship | e7067de3-829b-4f49-9e74-64811eabc202 | Different role, employer, program, track or participant audience. |
| mlh-open-source-fellowship | Software Engineering / MLH Fellowship | 3315d104-83a3-43a6-8c08-2969bac63c56 | Different role, employer, program, track or participant audience. |
| mlh-production-engineering-fellowship | Open Source / MLH Fellowship | a6a20658-6ce1-4986-9765-abf68d7688e7 | Different role, employer, program, track or participant audience. |
| mlh-production-engineering-fellowship | Production Engineering (Site Reliability) / MLH Fellowship | f3bc59fe-9e83-4bd8-b62b-2788656fc48f | Keep for comparison |
| mlh-software-engineering-fellowship | Learn by Doing / MLH Fellowship | f135233b-b423-437b-be5c-141f47022c24 | General careers, event, jobs or organization index would replace a more specific program source. |
| mlh-software-engineering-fellowship | Open Source / MLH Fellowship | 43eecc58-805b-49cc-aacd-9a1adac0a0b6 | Different role, employer, program, track or participant audience. |
| mlh-software-engineering-fellowship | Software Engineering / MLH Fellowship | 5dc87e30-5afd-4e38-8738-f0fe63c16077 | Keep for comparison |
| mlh-web3-engineering-fellowship | Software Engineering / MLH Fellowship | 674fe4af-4384-459d-8ee9-7f0a54475893 | Different role, employer, program, track or participant audience. |
| mlh-web3-engineering-fellowship | Learn by Doing / MLH Fellowship | 42d0d337-0438-46b7-b3cc-c48d564fd822 | General careers, event, jobs or organization index would replace a more specific program source. |
| neo-scholars | Residency / Neo Portal | 7d08ce43-6722-48f4-aa7e-2d48dd1112ef | Different role, employer, program, track or participant audience. |
| neo-scholars | Learn more about Neo Scholars | 97c173f9-72c8-480f-808b-f6a760edfea1 | Error, malformed path or session-specific link. Do not use as a canonical source. |
| neo-scholars | Neo Residency | 04821ccd-3dcd-4aea-99f7-477dfc776d18 | Different role, employer, program, track or participant audience. |
| neo-scholars | Neo Residency - Neo Portal | 49e248d4-8271-4386-8a1f-68201f22ea3b | Different role, employer, program, track or participant audience. |
| neo-scholars | Neo Scholars | cc1637ab-7672-4a4d-b4bf-cdbe4054e01b | Keep for comparison |
| new-technologists-academy | The New Technologists | 48ed6bc2-e5f3-482f-a935-4d7af6df9ae1 | Already monitored or a tracking or host variant of the monitored page. |
| new-technologists-academy | The New Technologists - FAQ | 91410ca3-42ee-4222-92b4-3858be36b2c3 | Informational article or supporting documentation, not a substitute for the monitored application page. |
| new-technologists-academy | The New Technologists - FAQ | f9218df6-6551-4d66-b409-e7294160fdfd | Informational article or supporting documentation, not a substitute for the monitored application page. |
| nsf-reu-computer-science | Search / NSF Education & Training Application / ETAP | ef8e29ee-a685-4bc3-b012-c2cbdfa360c1 | General careers, event, jobs or organization index would replace a more specific program source. |
| nvidia-ignite | Compiler Software Engineering Intern - Summer 2027 | a280babf-a574-4265-80f2-540cbdaedaf9 | Different role, employer, program, track or participant audience. |
| nvidia-ignite | University Recruiting and Early-Talent Programs / NVIDIA Career | 0683fac2-a053-4b58-802f-53b9a480f352 | Error, malformed path or session-specific link. Do not use as a canonical source. |
| nvidia-ignite | NVIDIA 2027 Ignite Internships: Hardware Engineering | 92f79c70-959e-4d86-8fa7-fabc6df60306 | Keep for comparison |
| nvidia-ignite | NVIDIA 2027 Ignite Internships: Hardware Engineering | c0d88c76-53a1-4c73-b721-179d2445cf2e | Resume submission shortcut. A corresponding public requisition is already queued. |
| nvidia-ignite | NVIDIA 2027 Ignite Internships: Software Engineering | 92077fc0-7b2c-4f9e-9f0d-98af0969ffa5 | Resume submission shortcut. A corresponding public requisition is already queued. |
| nvidia-ignite | Search for Jobs | e7698326-8b34-42f1-a084-adb9a81b404a | Earlier cycle than the monitored intake. Keep the historical record only. |
| nvidia-ignite | NVIDIA 2027 Ignite Internships: Software Engineering | 73792247-9462-49ab-b35b-eb9ab5ecc720 | Keep for comparison |
| nvidia-ignite | Your Future Career Starts Here | 1028836a-ec17-4154-b115-9dcbaa6b31ed | Keep for comparison |
| openai-foundation-fellowship-2027 | Frequently asked questions · OpenAI Foundation Fellowship | 52d92c44-cd2b-44fc-8750-6413e69daee9 | Informational article or supporting documentation, not a substitute for the monitored application page. |
| openai-foundation-fellowship-2027 | OpenAI Foundation Fellowship | 7a65209c-29f0-425d-b95e-a884f5b9bddb | Keep for comparison |
| outreachy | The Announce August 2026 Archive by subject | 7e4162cf-2874-4351-a903-0da52388d820 | Earlier cycle than the monitored intake. Keep the historical record only. |
| outreachy | The Announce August 2026 Archive by thread | fa0ce67a-abe5-430c-af82-c52715179e8d | Earlier cycle than the monitored intake. Keep the historical record only. |
| outreachy | Outreachy | b739c81e-0b3a-4abf-8fab-5bb5d0995ab6 | Earlier cycle than the monitored intake. Keep the historical record only. |
| outreachy | Outreachy / Internships Supporting Diversity in Tech - Outreachy | d3b8f2a6-14de-4d8e-9f08-7128d7e9407b | General careers, event, jobs or organization index would replace a more specific program source. |
| outreachy | Outreachy / Internships Supporting Diversity in Tech - Outreachy | 828ab0be-21d4-42cb-821f-aff9eed91553 | General careers, event, jobs or organization index would replace a more specific program source. |
| outreachy | Applicant Guide / Outreachy Documentation | 9dba95ee-bcff-4766-9c9e-f7f85e9d5be5 | Keep for comparison |
| pear-prime-2027 | News & Events - Pear VC | 483ac6dc-0a41-4c8a-89dc-d24e0f1c69bc | General careers, event, jobs or organization index would replace a more specific program source. |
| pear-prime-2027 | Pear Prime: Where 001 landed and introducing 002 - Pear VC | b48dba92-deba-4cd1-9074-76e3577ad0f9 | Informational article or supporting documentation, not a substitute for the monitored application page. |
| perella-weinberg-advisory-prep-program | Events - ATS - Perella Weinberg Partners | 7c7d78b2-1b66-489b-89a6-5e0535530de2 | General careers, event, jobs or organization index would replace a more specific program source. |
| pwc-engineer-your-career | Entry Level Engineering and Technology Jobs | 63ed4b48-0a65-47d1-a024-42d2759c0a84 | General careers, event, jobs or organization index would replace a more specific program source. |
| pwc-engineer-your-career | Software Engineering & AI Careers / PwC | 54896aaa-7b59-4d38-9578-d749bcc556e6 | General careers, event, jobs or organization index would replace a more specific program source. |
| pwc-engineer-your-career | Explore Entry level careers at PwC | c8272437-4f73-47ab-a54c-95c1e432f286 | General careers, event, jobs or organization index would replace a more specific program source. |
| rothschild-sophomore-leadership-program | US Global Advisory / 2026 Sophomore Leadership Program - Rothschild & Co | 082cd62c-f610-4bae-92bf-3012f2a61332 | Keep for comparison |
| seo-tech-developer-core | FAQ / SEO Tech Developer | 8fab1451-ed46-4f81-807b-5f471720d3a4 | Keep for comparison |
| seo-tech-developer-first-year-academy | FAQ / SEO Tech Developer | 637864e9-3352-47e7-930a-3aa55f0dbcff | Keep for comparison |
| sig-capital-markets-discovery-2027 | US Discovery Programs / Susquehanna | 691fa57c-bf42-45bd-b9d4-2fe6afee2715 | Keep for comparison |
| sig-capital-markets-discovery-2027 | Discovery Program: Capital Markets (On-site) in New York, New York / Susquehanna International Group, LLP | 116cdf95-aaa6-4af3-abc5-dbff18ad0794 | Keep for comparison |
| sig-capital-markets-discovery-2027 | Discovery Program: Capital Markets (On-site) in New York, New York / Susquehanna International Group, LLP | 53ae4061-78e9-411c-881b-30feb33496d8 | Keep for comparison |
| sig-first-year-quant-discovery-2027 | Quantitative Trading Discovery Programs / Susquehanna Careers | 32cba61f-3047-42b9-98fb-582857a68c96 | Keep for comparison |
| sig-first-year-quant-discovery-2027 | Discovery Event: High School + First Year College Students (Virtual) in Bala Cynwyd (Greater Philadelphia), Pennsylvania / Susquehanna Inter | 91c3f712-3249-41bd-b3cf-8ce7e8bd237b | Keep for comparison |
| sig-first-year-quant-discovery-2027 | Susquehanna International Group, LLP Careers | 40cda454-6b2a-486d-b3b5-9c754eafd375 | General careers, event, jobs or organization index would replace a more specific program source. |
| sig-first-year-quant-discovery-2027 | US Discovery Programs - SIG Careers - Susquehanna | 42e19401-9d68-421b-bc91-d2b17220bb76 | Keep for comparison |
| sig-first-year-quant-discovery-2027 | Discovery Programs - SIG Careers - Susquehanna | 0fdfe281-e072-454d-84a0-49831d603017 | Keep for comparison |
| sig-growth-equity-discovery-2027 | Discovery Program: Growth Equity (On-site) in Bala Cynwyd (Philadelphia Area), Pennsylvania / Susquehanna International Group, LLP | a1181bae-9f44-451a-b701-7d8213bca1a0 | Keep for comparison |
| sig-growth-equity-discovery-2027 | Discovery Program: Growth Equity (On-site) in Bala Cynwyd (Philadelphia Area), Pennsylvania / Susquehanna International Group, LLP | c2ce7401-b745-43c4-a39f-890c3f48d735 | Keep for comparison |
| sig-quant-trading-strategy-discovery-2027 | Quantitative Trading Discovery Programs / Susquehanna Careers | 2b221a9e-a577-48db-9823-13c0cb06f8dc | Keep for comparison |
| sig-quant-trading-strategy-discovery-2027 | PhD Discovery Summit (On-Site) in Dublin, Ireland / Susquehanna International Group, LLP | 545edb33-7ccc-4171-a5fe-bc715fb141c6 | Different role, employer, program, track or participant audience. |
| sig-quant-trading-strategy-discovery-2027 | Discovery Programme: Quantitative Trading & Quantitative Strategy Development (On-site - Dublin or London) in Dublin, Ireland / Susquehanna  | bc96154c-551a-41ad-b21d-1bd6e41dbe33 | Keep for comparison |
| sig-quant-trading-strategy-discovery-2027 | Discovery Program: Capital Markets (On-site) in New York, New York / Susquehanna International Group, LLP | 32342022-c7e3-4c95-9b20-11e6b1a11a9c | Different role, employer, program, track or participant audience. |
| sig-quant-trading-strategy-discovery-2027 | Hong Kong Trading Systems Engineer Discovery Program: April 2027 in Hong Kong, Hong Kong / Susquehanna International Group, LLP | d76bdec5-5345-407f-b8e8-93486095f66c | Different role, employer, program, track or participant audience. |
| sig-quant-trading-strategy-discovery-2027 | APAC Jobs / Susquehanna Careers | f5d4069e-6c2e-4838-baf4-d1a7adf40b5d | General careers, event, jobs or organization index would replace a more specific program source. |
| sig-quant-trading-strategy-discovery-2027 | Discovery Programs / Susquehanna Careers | 0f4697dd-a865-48cd-8911-ed707c42cf3a | Keep for comparison |
| sig-quant-trading-strategy-discovery-2027 | Discovery Programme: Quantitative Trading & Quantitative Strategy Development (On-site - Dublin or London) in Dublin, Ireland / Susquehanna  | 86e287bf-dce2-4933-8b0f-a3ae21ca5fb1 | Keep for comparison |
| sig-trading-system-engineer-discovery-2027 | Quantitative Trading Discovery Programs / Susquehanna Careers | d76a434e-96c7-434f-9370-2cdddfd54a9e | Different role, employer, program, track or participant audience. |
| sig-trading-system-engineer-discovery-2027 | Discovery Programme: Trading System Engineer (On-site) in Dublin, Ireland / Susquehanna International Group, LLP | 34531ebe-0732-491a-be01-59754cc4c417 | Keep for comparison |
| sig-trading-system-engineer-discovery-2027 | Dublin Jobs / Susquehanna Careers | 0020edaf-7a02-4e93-9fda-02a5f73c0ddc | General careers, event, jobs or organization index would replace a more specific program source. |
| sig-trading-system-engineer-discovery-2027 | Technology Discovery Programs - SIG Careers - Susquehanna | c892f810-c575-40e3-bad9-18dd7c4fdc4c | Keep for comparison |
| sig-trading-system-engineer-discovery-2027 | Global Campus Jobs / Susquehanna Careers | a2cab488-f6c3-41e7-84e4-7bc2458776a1 | General careers, event, jobs or organization index would replace a more specific program source. |
| sig-trading-system-engineer-discovery-2027 | Discovery Programs - SIG Careers - Susquehanna | 760b57f8-38f6-4c86-8b53-226c7ba76f36 | Keep for comparison |
| sig-trading-system-engineer-discovery-2027 | Discovery Program: Trading System Engineer (On-site) in Bala Cynwyd (Philadelphia Area), Pennsylvania / Susquehanna International Group, LLP | a3641bef-55cb-4fe8-a1ec-a6adeb062be7 | Keep for comparison |
| spar-ai-safety-spring-2027 | Express interest in SPAR | 5adaaa03-e020-4ea4-9b84-025c1cc7f311 | Keep for comparison |
| spar-ai-safety-spring-2027 | SPAR Fellow Application | 2baf48d8-13b3-4e70-aea0-fa50cd5a14f8 | Keep for comparison |
| spar-ai-safety-spring-2027 | SPAR - Become a Mentor | 48a27378-4eef-4c30-b941-1c34dfc87e58 | Different role, employer, program, track or participant audience. |
| spar-ai-safety-spring-2027 | SPAR - Flexible fellowship on AI risk | 1374cdaa-09bd-4f44-b7bb-3e6ce3a6819d | Already monitored or a tracking or host variant of the monitored page. |
| standard-chartered-spring-insight-2027-us | Spring Insight Programme 2027 - US Job Details / Standard Chartered Bank | 2ec633b1-f437-4bf5-86d8-7c1ed907e7e8 | Keep for comparison |
| uber-career-prep | Engineering | 813a57d4-baa7-405f-a39b-8b5333fb7eb7 | General careers, event, jobs or organization index would replace a more specific program source. |
| uber-career-prep | Emerging Talent | c40151d9-0c84-4613-8ebd-8f11056424c6 | General careers, event, jobs or organization index would replace a more specific program source. |
| uber-career-prep | Meet one of Uber’s top Engineering interviewers | a7d2c86e-2d82-4e9b-9b13-44868d2e2baa | Informational article or supporting documentation, not a substitute for the monitored application page. |
| uber-career-prep | From community college to Silicon Valley: My Uber Career Prep story | 31357251-aa20-4eee-b36b-57a183e62389 | Informational article or supporting documentation, not a substitute for the monitored application page. |
| virtu-womens-winternship-watch | Job Application for Internship - Software Engineer at Virtu Financial | f08388bf-eaf5-4b31-91ba-191e255f4285 | Different role, employer, program, track or participant audience. |
| virtu-womens-winternship-watch | Job Application for Internship - Trading Applications Software Engineer (Front-end) at Virtu Financial | 05ce9ead-9dc8-4a1a-9813-ed29087946f4 | Different role, employer, program, track or participant audience. |
| virtu-womens-winternship-watch | Jobs at Virtu Financial | 39040308-80f4-4307-9078-e24f41700b8b | Keep for comparison |
| virtu-womens-winternship-watch | Job Application for Women's Winternship at Virtu Financial | e73580ad-a8ab-4c2a-8724-27ad15efd6dd | Keep for comparison |
| virtu-womens-winternship-watch | Job Application for Women's Winternship at Virtu Financial | 55de403c-800b-4f35-9358-859e07afd68b | Keep for comparison |
| weiss-underclassmen-fellowship | Job Application for 2027 Underclassmen Fellowship at Weiss Asset Management | 968a71ba-2e70-4f6f-8c9f-4144cf6e17f1 | Keep for comparison |
| weiss-underclassmen-fellowship | Job Application for 2025 Underclassmen Fellowship ... | 8fb1aa09-00ae-4336-aa6b-868bae14bad1 | Earlier cycle than the monitored intake. Keep the historical record only. |
| weiss-underclassmen-fellowship | Job Application for Underclassmen Fellowship - Resume Drop at Weiss Asset Management | 7c4b5998-b472-47fe-b238-df3c73c95dc9 | Keep for comparison |
