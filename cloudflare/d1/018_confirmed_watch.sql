-- Existing watches have no eligibility confirmation. Never infer one.
alter table beta_program_watches add column eligibility_key text;
