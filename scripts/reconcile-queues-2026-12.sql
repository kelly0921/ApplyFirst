-- Reviewed against the Dec 25 snapshot. Run separately from schema migrations.
-- Recheck counts on a local snapshot before release. Changed or already reviewed
-- rows are skipped. No URL approvals, catalog writes or delivery actions.


-- Already monitored or a tracking or host variant of the monitored page.
with reviewed(id, version, program, monitored_url) as (values
  ('43d9fcc7-3a6f-4238-8fcd-ed02dd47d2ca', '2026-12-19T03:30:48.768Z', 'citadel-womens-datathon-2027', 'https://www.citadel.com/careers/programs-and-events/datathons/apply-womens-datathon/'),
  ('eeab6dfe-8ea7-49e1-908f-c2b6faf89603', '2026-12-18T03:30:46.067Z', 'google-summer-of-code', 'https://developers.google.com/open-source/gsoc/timeline'),
  ('d9c2a247-7014-4e95-82db-4ee50392631f', '2026-11-23T00:30:48.407Z', 'hack-diversity-fellowship-watch', 'https://www.hackdiversity.com/'),
  ('6cfc2bb3-2cc5-473e-a66e-89f57a9c93ef', '2026-12-17T21:30:46.663Z', 'hrt-explore-hrt-us', 'https://www.hudsonrivertrading.com/hrt-job/explore-hrt/'),
  ('0da6ebcf-fb70-4ff4-9668-deb098d48a37', '2026-12-17T21:30:46.533Z', 'hrt-explore-hrt-us', 'https://www.hudsonrivertrading.com/hrt-job/explore-hrt/'),
  ('48ed6bc2-e5f3-482f-a935-4d7af6df9ae1', '2026-12-21T02:00:46.522Z', 'new-technologists-academy', 'https://newtechnologists.com/'),
  ('1374cdaa-09bd-4f44-b7bb-3e6ce3a6819d', '2026-12-20T18:00:48.580Z', 'spar-ai-safety-spring-2027', 'https://www.sparai.org/')
)
update discovery_candidates as d set status='rejected', reviewed_by='queue-review-20261225',
  review_note='Already monitored or a tracking or host variant of the monitored page.', reviewed_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),
  updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
from reviewed v
where d.status='pending_review' and d.id=v.id and d.updated_at=v.version and d.program_id=v.program
  and exists(select 1 from official_sources s where s.id=d.official_source_id and s.enabled=1
    and s.program_id=v.program and s.url=v.monitored_url);

-- Earlier cycle than the monitored intake. Keep the historical record only.
with reviewed(id, version, program, monitored_url) as (values
  ('8f0ad91d-c7e9-4897-bda3-3cbdcf3c5d4d', '2026-12-20T18:00:46.523Z', '3percentclub-ai-architect-winter-2027', 'https://www.3percentclub.org/winter'),
  ('7c3286ff-c262-4b65-967e-a0d1e18a4c55', '2026-11-20T00:30:47.366Z', 'bain-capital-investors-of-tomorrow', 'https://baincapital.wd1.myworkdayjobs.com/en-US/External_Public/job/Bain-Capital-Investors-of-Tomorrow---November-December-2026_REQ_108406'),
  ('56f25354-48fe-40eb-91ed-89a158b66956', '2026-11-20T00:30:47.121Z', 'bain-capital-investors-of-tomorrow', 'https://baincapital.wd1.myworkdayjobs.com/en-US/External_Public/job/Bain-Capital-Investors-of-Tomorrow---November-December-2026_REQ_108406'),
  ('c1f499b4-45b6-498a-91f8-6d8893f627ed', '2026-10-29T22:00:47.381Z', 'bain-capital-investors-of-tomorrow', 'https://baincapital.wd1.myworkdayjobs.com/en-US/External_Public/job/Bain-Capital-Investors-of-Tomorrow---November-December-2026_REQ_108406'),
  ('0cbc0740-4114-4ec6-840f-b35f060c56c8', '2026-11-07T23:30:47.216Z', 'bain-capital-investors-of-tomorrow', 'https://baincapital.wd1.myworkdayjobs.com/en-US/External_Public/job/Bain-Capital-Investors-of-Tomorrow---November-December-2026_REQ_108406'),
  ('c7ae9ed0-660c-48c1-8df7-3e45955e1c96', '2026-12-16T22:30:47.599Z', 'capital-one-students-grads-event-feed', 'https://capitalone.eightfold.ai/events/open?domain=capitalone.com'),
  ('40a22490-c456-4dc3-b2d3-6d36ca6f5961', '2026-12-19T22:30:48.765Z', 'capital-one-students-grads-event-feed', 'https://capitalone.eightfold.ai/events/open?domain=capitalone.com'),
  ('3032e09a-db67-4003-8093-5a2a68a2ae61', '2026-12-07T22:00:48.057Z', 'capital-one-students-grads-event-feed', 'https://capitalone.eightfold.ai/events/open?domain=capitalone.com'),
  ('8399899d-a220-4163-a6da-ac42b8400175', '2026-12-19T22:30:48.340Z', 'capital-one-students-grads-event-feed', 'https://capitalone.eightfold.ai/events/open?domain=capitalone.com'),
  ('7e4162cf-2874-4351-a903-0da52388d820', '2026-12-20T23:30:50.429Z', 'outreachy', 'https://www.outreachy.org/apply/project-selection/'),
  ('fa0ce67a-abe5-430c-af82-c52715179e8d', '2026-12-13T23:00:46.898Z', 'outreachy', 'https://www.outreachy.org/apply/project-selection/'),
  ('b739c81e-0b3a-4abf-8fab-5bb5d0995ab6', '2026-12-13T23:00:46.775Z', 'outreachy', 'https://www.outreachy.org/apply/project-selection/'),
  ('8fb1aa09-00ae-4336-aa6b-868bae14bad1', '2026-12-01T05:30:47.356Z', 'weiss-underclassmen-fellowship', 'https://job-boards.greenhouse.io/weissassetmanagement'),
  ('e7698326-8b34-42f1-a084-adb9a81b404a', '2026-12-20T23:00:47.237Z', 'nvidia-ignite', 'https://www.nvidia.com/en-us/about-nvidia/careers/university-recruiting/')
)
update discovery_candidates as d set status='rejected', reviewed_by='queue-review-20261225',
  review_note='Earlier cycle than the monitored intake. Keep the historical record only.', reviewed_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),
  updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
from reviewed v
where d.status='pending_review' and d.id=v.id and d.updated_at=v.version and d.program_id=v.program
  and exists(select 1 from official_sources s where s.id=d.official_source_id and s.enabled=1
    and s.program_id=v.program and s.url=v.monitored_url);

-- Different role, employer, program, track or participant audience.
with reviewed(id, version, program, monitored_url) as (values
  ('d7e0f895-c128-4edb-87ff-330a4393f9f1', '2026-12-02T03:30:46.575Z', 'bain-capital-investors-of-tomorrow', 'https://baincapital.wd1.myworkdayjobs.com/en-US/External_Public/job/Bain-Capital-Investors-of-Tomorrow---November-December-2026_REQ_108406'),
  ('4f6c6d1e-1ed2-4bc0-8bce-4bdd28cffbba', '2026-11-23T01:30:48.044Z', 'bain-capital-investors-of-tomorrow', 'https://baincapital.wd1.myworkdayjobs.com/en-US/External_Public/job/Bain-Capital-Investors-of-Tomorrow---November-December-2026_REQ_108406'),
  ('09ae96ee-97ca-4b6e-b9f6-55153ea516d4', '2026-12-13T19:00:47.655Z', 'citadel-datathon-watch', 'https://www.citadel.com/careers/programs-and-events/datathons/'),
  ('5b1712b1-1033-47c4-b78b-11aa8876ec04', '2026-12-19T04:30:47.970Z', 'citi-early-identification', 'https://jobs.citi.com/early-career-programs-pre-internships'),
  ('ba921d0d-574d-45f3-9f74-c568223624ec', '2026-12-16T04:30:46.902Z', 'citi-early-identification', 'https://jobs.citi.com/early-career-programs-pre-internships'),
  ('5e9d5440-1296-4961-aef8-6eaa1ac96749', '2026-12-07T03:30:50.322Z', 'citi-early-identification', 'https://jobs.citi.com/early-career-programs-pre-internships'),
  ('969a4a21-bba9-49bc-b0f6-3f14056ff7b5', '2026-12-21T00:00:47.204Z', 'claude-corps-2027', 'https://job-boards.greenhouse.io/claudecorps/jobs/4402649009'),
  ('f43cbc2b-f141-438b-aaec-feed1c8125ba', '2026-12-02T20:30:48.644Z', 'cme-software-engineering-fellowship-2027', 'https://cmegroup.wd1.myworkdayjobs.com/en-US/cme_careers/job/Software-Engineering-Fellowship---Summer-2027_34824'),
  ('65958eb8-d78c-4cfc-97c7-35427281a58e', '2026-12-20T06:00:46.648Z', 'deutsche-bank-fic-nyc-2028', 'https://db.recsolu.com/jobs/peMNnhnvhIBj-AzUqy2KPQ?locale=en'),
  ('98e46111-ee29-4346-bb4b-3bc4e2b5251d', '2026-12-20T06:00:46.474Z', 'deutsche-bank-fic-nyc-2028', 'https://db.recsolu.com/jobs/peMNnhnvhIBj-AzUqy2KPQ?locale=en'),
  ('a97ed7d9-d64f-4d33-9413-4f345131a59d', '2026-10-25T20:31:22.769Z', 'develop-for-good-student-projects', 'https://form.jotform.com/222205224876150'),
  ('222b63da-347e-4915-bddc-0d1a2f074c34', '2026-11-17T00:30:49.063Z', 'linkedin-first-play', 'https://jobs.smartrecruiters.com/LinkedIn3/744000158394370-software-engineer-intern-first-play-summer-2027-mountain-view-ca-'),
  ('14553898-9405-4187-b4ba-7a8de7f351c3', '2026-12-20T17:30:46.392Z', 'madrona-maternal-family-ai-challenge-2027', 'https://www.madrona.com/ai-innovation-challenge/'),
  ('2c21845c-d6d3-46df-bdb2-5c45b54915e4', '2026-12-15T05:00:48.045Z', 'mlh-open-source-fellowship', 'https://fellowship.mlh.com/programs/open-source'),
  ('e7067de3-829b-4f49-9e74-64811eabc202', '2026-12-15T05:00:47.505Z', 'mlh-open-source-fellowship', 'https://fellowship.mlh.com/programs/open-source'),
  ('3315d104-83a3-43a6-8c08-2969bac63c56', '2026-12-20T06:30:49.655Z', 'mlh-open-source-fellowship', 'https://fellowship.mlh.com/programs/open-source'),
  ('a6a20658-6ce1-4986-9765-abf68d7688e7', '2026-12-21T00:30:46.580Z', 'mlh-production-engineering-fellowship', 'https://fellowship.mlh.com/'),
  ('43eecc58-805b-49cc-aacd-9a1adac0a0b6', '2026-12-20T23:30:46.554Z', 'mlh-software-engineering-fellowship', 'https://fellowship.mlh.com/apply'),
  ('674fe4af-4384-459d-8ee9-7f0a54475893', '2026-12-20T06:30:51.852Z', 'mlh-web3-engineering-fellowship', 'https://fellowship.mlh.com/programs/web3-engineering'),
  ('7d08ce43-6722-48f4-aa7e-2d48dd1112ef', '2026-12-14T22:00:47.297Z', 'neo-scholars', 'https://neo.com/scholars'),
  ('04821ccd-3dcd-4aea-99f7-477dfc776d18', '2026-11-16T20:00:48.777Z', 'neo-scholars', 'https://neo.com/scholars'),
  ('49e248d4-8271-4386-8a1f-68201f22ea3b', '2026-12-14T22:00:47.666Z', 'neo-scholars', 'https://neo.com/scholars'),
  ('a280babf-a574-4265-80f2-540cbdaedaf9', '2026-12-20T23:00:47.606Z', 'nvidia-ignite', 'https://www.nvidia.com/en-us/about-nvidia/careers/university-recruiting/'),
  ('545edb33-7ccc-4171-a5fe-bc715fb141c6', '2026-12-17T06:30:47.702Z', 'sig-quant-trading-strategy-discovery-2027', 'https://careers.sig.com/jobs/11148'),
  ('32342022-c7e3-4c95-9b20-11e6b1a11a9c', '2026-12-13T05:00:47.116Z', 'sig-quant-trading-strategy-discovery-2027', 'https://careers.sig.com/jobs/11148'),
  ('d76bdec5-5345-407f-b8e8-93486095f66c', '2026-12-04T02:00:47.450Z', 'sig-quant-trading-strategy-discovery-2027', 'https://careers.sig.com/jobs/11148'),
  ('d76a434e-96c7-434f-9370-2cdddfd54a9e', '2026-12-17T06:30:49.786Z', 'sig-trading-system-engineer-discovery-2027', 'https://careers.sig.com/predictions/jobs/11491?lang=en-us'),
  ('48a27378-4eef-4c30-b941-1c34dfc87e58', '2026-12-20T18:00:48.921Z', 'spar-ai-safety-spring-2027', 'https://www.sparai.org/'),
  ('f08388bf-eaf5-4b31-91ba-191e255f4285', '2026-11-04T21:30:52.330Z', 'virtu-womens-winternship-watch', 'https://www.virtu.com/careers/'),
  ('05ce9ead-9dc8-4a1a-9813-ed29087946f4', '2026-11-02T21:30:50.774Z', 'virtu-womens-winternship-watch', 'https://www.virtu.com/careers/'),
  ('4a62e482-c340-4400-b099-fe170c09ace8', '2026-12-08T05:00:46.998Z', 'kleiner-perkins-fellows', 'https://jobs.ashbyhq.com/kleinerperkinsfellows/ae095fcc-c38e-4c41-814d-b562f05fa776'),
  ('8fa9684f-533d-459c-9853-bc898f74f416', '2026-12-20T05:30:46.367Z', 'kleiner-perkins-physical-ai-2027', 'https://jobs.ashbyhq.com/kleinerperkinsfellows/4508eeaa-b957-444a-826c-1babcd979143')
)
update discovery_candidates as d set status='rejected', reviewed_by='queue-review-20261225',
  review_note='Different role, employer, program, track or participant audience.', reviewed_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),
  updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
from reviewed v
where d.status='pending_review' and d.id=v.id and d.updated_at=v.version and d.program_id=v.program
  and exists(select 1 from official_sources s where s.id=d.official_source_id and s.enabled=1
    and s.program_id=v.program and s.url=v.monitored_url);

-- Different location or cohort. Keep the regional application pages separate.
with reviewed(id, version, program, monitored_url) as (values
  ('a8d8ba66-b230-47ee-a0b7-ef94d1b88ead', '2026-12-20T06:30:46.614Z', 'five-rings-qt-connect-2027-eu-uk', 'https://job-boards.greenhouse.io/fiveringsllc/jobs/5473153008'),
  ('4893d976-5936-491a-b3f5-7264fb734938', '2026-12-19T01:30:46.295Z', 'five-rings-qt-connect-2027-us', 'https://job-boards.greenhouse.io/fiveringsllc/jobs/5473043008')
)
update discovery_candidates as d set status='rejected', reviewed_by='queue-review-20261225',
  review_note='Different location or cohort. Keep the regional application pages separate.', reviewed_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),
  updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
from reviewed v
where d.status='pending_review' and d.id=v.id and d.updated_at=v.version and d.program_id=v.program
  and exists(select 1 from official_sources s where s.id=d.official_source_id and s.enabled=1
    and s.program_id=v.program and s.url=v.monitored_url);

-- General careers, event, jobs or organization index would replace a more specific program source.
with reviewed(id, version, program, monitored_url) as (values
  ('6ed2ea8a-8db1-47d9-8eed-416907467c96', '2026-12-20T18:00:47.750Z', '3percentclub-ai-architect-winter-2027', 'https://www.3percentclub.org/winter'),
  ('249380ee-ccec-42e3-bdc6-3cf6b9fd8cd6', '2026-12-20T18:00:46.886Z', '3percentclub-ai-architect-winter-2027', 'https://www.3percentclub.org/winter'),
  ('86fe5b7c-d206-4a8f-b700-0881b3b82c09', '2026-12-19T05:30:47.467Z', 'akuna-trading-sneak-peek-2027', 'https://akunacapital.com/careers/job/8011500/'),
  ('0dc42938-f5c2-432a-ab4c-62d93c95db90', '2026-12-19T05:30:47.047Z', 'akuna-trading-sneak-peek-2027', 'https://akunacapital.com/careers/job/8011500/'),
  ('d944373f-2715-49a9-b7e4-a6fe687ce0a4', '2026-11-02T17:30:52.343Z', 'citadel-trading-invitational-watch', 'https://www.citadel.com/careers/programs-and-events/the-trading-invitational/'),
  ('e43040e5-022f-4757-ae86-fb75208d771e', '2026-12-19T03:30:49.568Z', 'citadel-womens-datathon-2027', 'https://www.citadel.com/careers/programs-and-events/datathons/apply-womens-datathon/'),
  ('0261d56f-6322-4ebe-b0ea-06f2b08139f9', '2026-11-14T00:00:48.338Z', 'citi-early-identification', 'https://jobs.citi.com/early-career-programs-pre-internships'),
  ('c3132354-87b6-43d4-882a-83788158c9f6', '2026-12-02T20:30:48.503Z', 'cme-software-engineering-fellowship-2027', 'https://cmegroup.wd1.myworkdayjobs.com/en-US/cme_careers/job/Software-Engineering-Fellowship---Summer-2027_34824'),
  ('88ad0472-0d36-466a-bafb-2d89e6c0fcea', '2026-12-20T06:00:46.285Z', 'deutsche-bank-fic-nyc-2028', 'https://db.recsolu.com/jobs/peMNnhnvhIBj-AzUqy2KPQ?locale=en'),
  ('e2bafac0-05ae-43ac-9c5a-d63b164ed713', '2026-12-09T22:00:46.861Z', 'five-rings-link-2027', 'https://job-boards.greenhouse.io/fiveringsllc/jobs/5394515008'),
  ('1af8e0b3-197e-4031-b37a-4eae1dcbc5fc', '2026-12-09T22:00:47.951Z', 'five-rings-link-2027', 'https://job-boards.greenhouse.io/fiveringsllc/jobs/5394515008'),
  ('d0adf746-0c44-4f9d-a04b-2c787c3433a9', '2026-12-20T06:30:47.088Z', 'five-rings-qt-connect-2027-eu-uk', 'https://job-boards.greenhouse.io/fiveringsllc/jobs/5473153008'),
  ('3c9962de-8598-491e-9d2a-27f861595fde', '2026-12-19T01:30:46.668Z', 'five-rings-qt-connect-2027-us', 'https://job-boards.greenhouse.io/fiveringsllc/jobs/5473043008'),
  ('9c9e8fe7-40a9-4702-ad4b-8a361dd1fee7', '2026-12-18T01:00:48.840Z', 'five-rings-qt-connect-2027-us', 'https://job-boards.greenhouse.io/fiveringsllc/jobs/5473043008'),
  ('bd5f9c3f-d0da-4060-8b37-d1eb3da5f535', '2026-12-20T06:00:47.829Z', 'grok-campus-lead-spring-2027', 'https://grok.com/campus-leads'),
  ('47602dec-bff2-46d5-98b5-a249b51b1dcd', '2026-12-20T06:00:47.667Z', 'grok-campus-lead-spring-2027', 'https://grok.com/campus-leads'),
  ('20b3877c-0fc6-4c59-ad47-8318b7a94a96', '2026-12-21T01:00:46.505Z', 'hackny-public-interest-lab', 'https://apply.hackny.org/apply/fellow'),
  ('cf0de63d-a9cb-477f-bf46-6b3c185766d8', '2026-12-19T21:30:48.145Z', 'hrt-explore-hrt-us', 'https://www.hudsonrivertrading.com/hrt-job/explore-hrt/'),
  ('2b9aa46a-10a3-4aba-b4a7-8f178e345cbb', '2026-12-09T22:30:46.706Z', 'imc-launchpad-us', 'https://www.imc.com/us/careers/students-graduates/programs/launchpad'),
  ('ce7cd8ca-b0ab-4150-bf0e-3a7a09bc6992', '2026-12-20T05:00:48.073Z', 'jane-street-bridge-watch', 'https://www.janestreet.com/join-jane-street/programs-and-events/bridge/'),
  ('391c2177-68da-4456-80ed-6f04e201c5a9', '2026-12-20T05:30:47.803Z', 'jane-street-fttp-2027-hkg', 'https://www.janestreet.com/apply-fttp-hkg/'),
  ('d696bee8-9392-494c-acff-ce57cd27906c', '2026-12-20T05:30:49.376Z', 'jane-street-fttp-2027-ldn', 'https://www.janestreet.com/apply-fttp-ldn/'),
  ('ab3e27fd-0c0b-4709-802b-ca95e40df597', '2026-12-20T07:00:49.642Z', 'jane-street-fttp-watch', 'https://www.janestreet.com/apply-fttp-nyc/'),
  ('6f55f545-0eae-4a91-9297-35a6e899d207', '2026-11-22T22:00:51.009Z', 'jane-street-in-focus-watch', 'https://www.janestreet.com/join-jane-street/programs-and-events/in-focus/'),
  ('94ce6af0-16de-40f3-9f33-d38a76b2c755', '2026-11-15T23:00:48.684Z', 'jane-street-in-focus-watch', 'https://www.janestreet.com/join-jane-street/programs-and-events/in-focus/'),
  ('570e7e23-7e84-4837-8b03-5d999fb17b5a', '2026-11-18T21:30:47.947Z', 'jane-street-in-focus-watch', 'https://www.janestreet.com/join-jane-street/programs-and-events/in-focus/'),
  ('e0e444d0-f09f-44a6-947c-193acd980d6e', '2026-12-01T22:30:50.353Z', 'jane-street-in-focus-watch', 'https://www.janestreet.com/join-jane-street/programs-and-events/in-focus/'),
  ('10898a4e-b2c8-4e31-8051-2999ced7b534', '2026-12-01T22:30:50.188Z', 'jane-street-in-focus-watch', 'https://www.janestreet.com/join-jane-street/programs-and-events/in-focus/'),
  ('b9548207-419c-4ab4-aa61-c23033528661', '2026-12-20T05:00:49.934Z', 'jane-street-insight-watch', 'https://www.janestreet.com/join-jane-street/programs-and-events/insight/'),
  ('9c271919-4117-4c38-97a2-f8f67af07980', '2026-12-20T07:00:52.210Z', 'kleiner-perkins-fellows', 'https://jobs.ashbyhq.com/kleinerperkinsfellows/ae095fcc-c38e-4c41-814d-b562f05fa776'),
  ('22f38232-3326-478a-87e8-c29e723548bb', '2026-12-20T05:30:46.172Z', 'kleiner-perkins-physical-ai-2027', 'https://jobs.ashbyhq.com/kleinerperkinsfellows/4508eeaa-b957-444a-826c-1babcd979143'),
  ('ba433802-8629-4cf9-8b42-7b94bf2723fe', '2026-12-20T17:30:46.536Z', 'madrona-maternal-family-ai-challenge-2027', 'https://www.madrona.com/ai-innovation-challenge/'),
  ('48b64e6d-2755-4c78-91ad-ab22b3898b5f', '2026-12-19T23:30:46.433Z', 'microsoft-discovery-program', 'https://careers.microsoft.com/v2/global/en/discoveryprogram'),
  ('0258c77d-c8b1-4da7-ab61-88f089553fc9', '2026-12-20T02:30:47.065Z', 'microsoft-explore-watch', 'https://careers.microsoft.com/v2/global/en/exploremicrosoft'),
  ('ef8e29ee-a685-4bc3-b012-c2cbdfa360c1', '2026-11-09T20:00:49.707Z', 'nsf-reu-computer-science', 'https://www.nsf.gov/funding/initiatives/reu'),
  ('d3b8f2a6-14de-4d8e-9f08-7128d7e9407b', '2026-12-20T23:30:50.068Z', 'outreachy', 'https://www.outreachy.org/apply/project-selection/'),
  ('828ab0be-21d4-42cb-821f-aff9eed91553', '2026-12-20T23:30:49.728Z', 'outreachy', 'https://www.outreachy.org/apply/project-selection/'),
  ('483ac6dc-0a41-4c8a-89dc-d24e0f1c69bc', '2026-12-20T01:00:49.271Z', 'pear-prime-2027', 'https://pear.vc/pear-prime-2027/'),
  ('7c7d78b2-1b66-489b-89a6-5e0535530de2', '2026-11-02T00:30:47.102Z', 'perella-weinberg-advisory-prep-program', 'https://pwpcareers.tal.net/vx/lang-en-GB/mobile-0/appcentre-1/brand-4/user-413790/xf-3692fcc9b38d/candidate/so/pm/1/pl/1/opp/1117-U-S-Advisory-Prep-Program/en-GB'),
  ('63ed4b48-0a65-47d1-a024-42d2759c0a84', '2026-12-19T07:30:46.636Z', 'pwc-engineer-your-career', 'https://jobs-us.pwc.com/us/en/engineer-your-career'),
  ('54896aaa-7b59-4d38-9578-d749bcc556e6', '2026-12-16T07:00:46.828Z', 'pwc-engineer-your-career', 'https://jobs-us.pwc.com/us/en/engineer-your-career'),
  ('c8272437-4f73-47ab-a54c-95c1e432f286', '2026-12-19T07:30:46.473Z', 'pwc-engineer-your-career', 'https://jobs-us.pwc.com/us/en/engineer-your-career'),
  ('40cda454-6b2a-486d-b3b5-9c754eafd375', '2026-12-10T00:30:48.181Z', 'sig-first-year-quant-discovery-2027', 'https://careers.sig.com/jobs/11571?lang=en-us'),
  ('f5d4069e-6c2e-4838-baf4-d1a7adf40b5d', '2026-12-03T01:30:48.514Z', 'sig-quant-trading-strategy-discovery-2027', 'https://careers.sig.com/jobs/11148'),
  ('0020edaf-7a02-4e93-9fda-02a5f73c0ddc', '2026-12-11T04:00:49.932Z', 'sig-trading-system-engineer-discovery-2027', 'https://careers.sig.com/predictions/jobs/11491?lang=en-us'),
  ('a2cab488-f6c3-41e7-84e4-7bc2458776a1', '2026-12-07T03:30:48.962Z', 'sig-trading-system-engineer-discovery-2027', 'https://careers.sig.com/predictions/jobs/11491?lang=en-us'),
  ('813a57d4-baa7-405f-a39b-8b5333fb7eb7', '2026-12-18T19:30:47.880Z', 'uber-career-prep', 'https://jobs.uber.com/en/teams/emerging-talent/careerprep/?countryiso2=us'),
  ('c40151d9-0c84-4613-8ebd-8f11056424c6', '2026-12-18T19:30:47.430Z', 'uber-career-prep', 'https://jobs.uber.com/en/teams/emerging-talent/careerprep/?countryiso2=us'),
  ('d8223d0a-a067-455d-9ef6-c53c47c4b3d2', '2026-12-20T06:30:49.211Z', 'mlh-open-source-fellowship', 'https://fellowship.mlh.com/programs/open-source'),
  ('f135233b-b423-437b-be5c-141f47022c24', '2026-12-20T23:30:46.928Z', 'mlh-software-engineering-fellowship', 'https://fellowship.mlh.com/apply'),
  ('42d0d337-0438-46b7-b3cc-c48d564fd822', '2026-12-20T06:30:51.422Z', 'mlh-web3-engineering-fellowship', 'https://fellowship.mlh.com/programs/web3-engineering')
)
update discovery_candidates as d set status='rejected', reviewed_by='queue-review-20261225',
  review_note='General careers, event, jobs or organization index would replace a more specific program source.', reviewed_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),
  updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
from reviewed v
where d.status='pending_review' and d.id=v.id and d.updated_at=v.version and d.program_id=v.program
  and exists(select 1 from official_sources s where s.id=d.official_source_id and s.enabled=1
    and s.program_id=v.program and s.url=v.monitored_url);

-- Informational article or supporting documentation, not a substitute for the monitored application page.
with reviewed(id, version, program, monitored_url) as (values
  ('94a7e631-6ed8-42e7-812f-9ecc1d6ebafb', '2026-12-21T00:30:48.187Z', 'hack-diversity-fellowship-watch', 'https://www.hackdiversity.com/'),
  ('ec08b7e8-c690-4d4a-8fc6-33d34def5f04', '2026-11-08T22:30:48.160Z', 'hack-diversity-fellowship-watch', 'https://www.hackdiversity.com/'),
  ('364808f4-4c33-4617-9714-41626077278d', '2026-12-14T00:30:49.759Z', 'hack-diversity-fellowship-watch', 'https://www.hackdiversity.com/'),
  ('fbc87ad0-6b64-4313-a440-8991a367ad09', '2026-12-21T00:30:47.825Z', 'hack-diversity-fellowship-watch', 'https://www.hackdiversity.com/'),
  ('2a061cf5-d6e9-437f-b3b7-618c257015ef', '2026-11-02T21:00:49.010Z', 'headstart-fellowship-watch', 'https://apply.headstartfellowship.com/'),
  ('91410ca3-42ee-4222-92b4-3858be36b2c3', '2026-12-21T02:00:46.357Z', 'new-technologists-academy', 'https://newtechnologists.com/'),
  ('f9218df6-6551-4d66-b409-e7294160fdfd', '2026-12-18T01:00:47.120Z', 'new-technologists-academy', 'https://newtechnologists.com/'),
  ('52d92c44-cd2b-44fc-8750-6413e69daee9', '2026-12-20T17:30:48.668Z', 'openai-foundation-fellowship-2027', 'https://fellowship.sites.openaifoundation.org/apply'),
  ('b48dba92-deba-4cd1-9074-76e3577ad0f9', '2026-12-20T01:00:49.077Z', 'pear-prime-2027', 'https://pear.vc/pear-prime-2027/'),
  ('a7d2c86e-2d82-4e9b-9b13-44868d2e2baa', '2026-10-29T17:00:51.792Z', 'uber-career-prep', 'https://jobs.uber.com/en/teams/emerging-talent/careerprep/?countryiso2=us'),
  ('31357251-aa20-4eee-b36b-57a183e62389', '2026-10-29T17:00:51.330Z', 'uber-career-prep', 'https://jobs.uber.com/en/teams/emerging-talent/careerprep/?countryiso2=us')
)
update discovery_candidates as d set status='rejected', reviewed_by='queue-review-20261225',
  review_note='Informational article or supporting documentation, not a substitute for the monitored application page.', reviewed_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),
  updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
from reviewed v
where d.status='pending_review' and d.id=v.id and d.updated_at=v.version and d.program_id=v.program
  and exists(select 1 from official_sources s where s.id=d.official_source_id and s.enabled=1
    and s.program_id=v.program and s.url=v.monitored_url);

-- Error, malformed path or session-specific link. Do not use as a canonical source.
with reviewed(id, version, program, monitored_url) as (values
  ('8d089a8b-fba1-4da1-a2ec-4e61838883ab', '2026-11-03T17:00:48.018Z', 'five-rings-link-2027', 'https://job-boards.greenhouse.io/fiveringsllc/jobs/5394515008'),
  ('3d0b083d-261c-46bf-b990-b0350598d36a', '2026-12-03T23:00:51.707Z', 'five-rings-qt-connect-2027-us', 'https://job-boards.greenhouse.io/fiveringsllc/jobs/5473043008'),
  ('00f40edd-a0a2-44bd-ba48-64174d53e33b', '2026-12-20T06:00:49.047Z', 'lfx-cncf-mentorship', 'https://contribute.cncf.io/blog/2026/12/14/cloud-native-project-monthly-december-2026/'),
  ('97c173f9-72c8-480f-808b-f6a760edfea1', '2026-12-14T22:00:46.296Z', 'neo-scholars', 'https://neo.com/scholars'),
  ('0683fac2-a053-4b58-802f-53b9a480f352', '2026-12-06T21:00:48.749Z', 'nvidia-ignite', 'https://www.nvidia.com/en-us/about-nvidia/careers/university-recruiting/')
)
update discovery_candidates as d set status='rejected', reviewed_by='queue-review-20261225',
  review_note='Error, malformed path or session-specific link. Do not use as a canonical source.', reviewed_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),
  updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
from reviewed v
where d.status='pending_review' and d.id=v.id and d.updated_at=v.version and d.program_id=v.program
  and exists(select 1 from official_sources s where s.id=d.official_source_id and s.enabled=1
    and s.program_id=v.program and s.url=v.monitored_url);

-- Resume submission shortcut. A corresponding public requisition is already queued.
with reviewed(id, version, program, monitored_url) as (values
  ('c0d88c76-53a1-4c73-b721-179d2445cf2e', '2026-12-02T21:00:46.889Z', 'nvidia-ignite', 'https://www.nvidia.com/en-us/about-nvidia/careers/university-recruiting/'),
  ('92077fc0-7b2c-4f9e-9f0d-98af0969ffa5', '2026-12-13T21:30:47.910Z', 'nvidia-ignite', 'https://www.nvidia.com/en-us/about-nvidia/careers/university-recruiting/')
)
update discovery_candidates as d set status='rejected', reviewed_by='queue-review-20261225',
  review_note='Resume submission shortcut. A corresponding public requisition is already queued.', reviewed_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),
  updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
from reviewed v
where d.status='pending_review' and d.id=v.id and d.updated_at=v.version and d.program_id=v.program
  and exists(select 1 from official_sources s where s.id=d.official_source_id and s.enabled=1
    and s.program_id=v.program and s.url=v.monitored_url);

-- The newer alert must still be the current record, for the same type and source.
with reviewed(id, version, replacement) as (values
  ('e2666f80-4368-46fa-bb19-a38eb8378219', '2026-12-18T05:30:53.028Z', 'b3b10a27-e70a-4c94-bd83-352da4597e77'),
  ('db771b6f-d9ac-4832-a918-dce39ae2b9ee', '2026-12-05T06:30:46.135Z', 'a2894809-1533-480d-90bb-633c14efd552'),
  ('96e89fcc-fcdb-4cce-bda0-a65e6a542c22', '2026-11-27T02:30:46.620Z', 'b3b10a27-e70a-4c94-bd83-352da4597e77'),
  ('7d5cd5b2-5c40-478a-a697-1c2f3c3c4736', '2026-11-28T18:17:07.453Z', 'dd4e231a-5165-4367-9f94-e486810c4f72'),
  ('f52a19b0-df47-43ab-b9fb-2c58eb97f58c', '2026-12-18T04:03:21.457Z', '3cc3b517-1ede-4c55-865e-18ff7ea07050')
)
update alert_candidates as old set status='dismissed',
  reviewed_by='queue-review-20261225/superseded/'||v.replacement, reviewed_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),
  updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
from reviewed v
where old.id=v.id and old.updated_at=v.version and old.status='pending_review'
  and exists(select 1 from program_alert_states s join alert_candidates newer on newer.id=s.last_alert_candidate_id
    where s.program_id=old.program_id and s.official_source_id=old.official_source_id
      and newer.id=v.replacement and newer.program_id=old.program_id and newer.official_source_id=old.official_source_id
      and newer.candidate_type=old.candidate_type and newer.created_at>old.created_at
      and newer.status in ('pending_review','auto_sent','sent','auto_ready'))
  and not exists(select 1 from alert_deliveries d where d.alert_candidate_id=old.id and d.status in ('queued','sent','sending'))
  and not exists(select 1 from proactive_delivery_items i where i.alert_candidate_id=old.id);

-- Reject duplicate leads through the candidate-to-rejected path. Existing
-- program verification, monitoring and email settings remain unchanged.
with reviewed(id, version, program, reason) as (values
  ('radar-87067253fc4c4fe680465edf4040dd73', '2026-11-17T04:19:47.572Z', 'adobe-digital-academy', 'Already in the library with an enabled source at this exact URL. Duplicate lead only.'),
  ('radar-7c0ac380e912da2175e28d6360891257', '2026-11-17T04:19:47.572Z', 'alumni-ventures-venture-fellow-2027', 'Already in the library with an enabled source at this exact URL. Duplicate lead only.'),
  ('radar-84b92052d84fbb6a1fced6721adfa2b8', '2026-11-17T04:19:47.572Z', 'apple-swift-student-challenge-2027', 'Already in the library with an enabled source at this exact URL. Duplicate lead only.'),
  ('radar-8c299e81e549f507e06ff9cdf5b54a23', '2026-11-17T04:19:47.572Z', 'dorm-room-fund-investment-partner', 'Already in the library with an enabled source at this exact URL. Duplicate lead only.'),
  ('0b576159-6f00-4038-a224-012b5de152b1', '2026-12-17T12:00:46.070Z', '', 'Funding for organizations or training providers. No participant intake established.'),
  ('c8a7b8a0-87ac-4f7e-9cb4-878a8d61d1f9', '2026-12-06T12:00:47.701Z', '', 'Vendor, reseller or partner directory. No selective participant experience established.'),
  ('e4cba623-7558-4128-a2a6-e198c33312e0', '2026-12-06T12:00:47.117Z', '', 'Vendor, reseller or partner directory. No selective participant experience established.'),
  ('radar-b41fd112dac268d2557798467a74028b', '2026-11-17T04:19:47.572Z', 'lime-connect-fellowship', 'Already in the library with an enabled source at this exact URL. Duplicate lead only.'),
  ('04a197c2-851c-473c-9da4-0da16b3d541b', '2026-12-02T12:00:46.562Z', '', 'Policy, research report or regional overview. No specific participant opportunity established.'),
  ('8bcbfacd-712e-4f4d-a2f3-8c0da39871d7', '2026-12-11T12:00:46.296Z', '', 'Policy, research report or regional overview. No specific participant opportunity established.'),
  ('055a3cb4-6732-4f96-8158-e0da08164a7c', '2026-12-11T12:00:46.155Z', '', 'Policy, research report or regional overview. No specific participant opportunity established.'),
  ('383a2256-7f6a-4015-9ed5-1253b72b5525', '2026-12-13T12:00:47.094Z', '', 'Vendor, reseller or partner directory. No selective participant experience established.'),
  ('70595a6f-4a43-4e8d-82ee-8aa82dfe6519', '2026-12-13T12:00:46.667Z', '', 'Business-owner training or adoption initiative. No participant deployment role identified.'),
  ('ac21a3b0-95f6-45e5-be10-a1d7ce814f02', '2026-12-13T12:00:46.171Z', '', 'Business-owner training or adoption initiative. No participant deployment role identified.'),
  ('radar-553dccb6ce7a0d4f6f44ee8d24c683bf', '2026-11-17T04:45:40.614Z', 'pear-fellows', 'Already in the library with an enabled source at this exact URL. Duplicate lead only.'),
  ('radar-7a192813f39541522b9a9c9c9d32141f', '2026-11-17T04:19:47.572Z', 'pear-prime-2027', 'Already in the library with an enabled source at this exact URL. Duplicate lead only.'),
  ('5c8dcd8e-1624-4f97-9885-dbda54c182f3', '2026-12-05T12:00:46.967Z', '', 'Vendor, reseller or partner directory. No selective participant experience established.'),
  ('e3ec761b-84a2-4170-bfdf-2316e8def4de', '2026-12-05T12:00:46.561Z', '', 'Vendor, reseller or partner directory. No selective participant experience established.'),
  ('f6bb393b-4d26-4342-92a8-f60e56756fec', '2026-12-05T12:00:46.143Z', '', 'Vendor, reseller or partner directory. No selective participant experience established.'),
  ('ef8547c7-0fb0-4679-8326-38aecf7e6277', '2026-12-10T12:00:46.602Z', '', 'Policy, research report or regional overview. No specific participant opportunity established.'),
  ('abfebb8f-7d96-4845-a6b7-f7a61812ea07', '2026-12-10T12:00:46.166Z', '', 'Organization homepage. A specific volunteer program is already tracked separately.'),
  ('b8daae74-bc43-4dc1-a9d1-3f303e8a676e', '2026-12-12T12:00:47.368Z', '', 'Funding for organizations or training providers. No participant intake established.'),
  ('29f93422-4f3d-4c79-b493-7c49bf818f18', '2026-12-12T12:00:46.897Z', '', 'Funding for organizations or training providers. No participant intake established.'),
  ('54b27c3f-b4a2-4cb5-8a2e-4ddcf06b8c10', '2026-12-12T12:00:46.430Z', '', 'Funding for organizations or training providers. No participant intake established.')
)
update new_program_candidates as n set status='rejected', review_note=v.reason,
  duplicate_type=case when v.program!='' then 'existing_cycle' else n.duplicate_type end,
  duplicate_program_id=case when v.program!='' then v.program else n.duplicate_program_id end,
  reviewed_by='queue-review-20261225', rejected_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),
  updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
from reviewed v
where n.id=v.id and n.status='candidate' and n.updated_at=v.version and n.source='scheduled_research'
  and (v.program='' or exists(select 1 from official_sources s join program_delivery_catalog c on c.program_id=s.program_id
    where s.program_id=v.program and s.enabled=1 and s.url=n.official_url));

insert or ignore into new_program_candidate_events(id,candidate_id,from_status,to_status,note,actor,created_at)
select 'queue-review-20261225/'||id,id,'candidate','rejected',review_note,reviewed_by,rejected_at
from new_program_candidates where reviewed_by='queue-review-20261225' and status='rejected';
