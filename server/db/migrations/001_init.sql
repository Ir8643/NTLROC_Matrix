-- Core schema for NTLROC test tracking.

CREATE TABLE users (
  id          serial PRIMARY KEY,
  name        text NOT NULL,
  initials    text UNIQUE,
  email       text UNIQUE,
  role        text NOT NULL DEFAULT 'tester' CHECK (role IN ('admin', 'tester')),
  active      boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_name_lower ON users (lower(name));

-- A test period, e.g. "SeptDec2026" for VRS or "Dec 2026" for IP CTS.
CREATE TABLE test_cycles (
  id          serial PRIMARY KEY,
  name        text NOT NULL,
  program     text NOT NULL CHECK (program IN ('VRS', 'IPCTS')),
  start_date  date,
  end_date    date,
  status      text NOT NULL DEFAULT 'active' CHECK (status IN ('planned', 'active', 'closed')),
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (program, name)
);

CREATE TABLE providers (
  id    serial PRIMARY KEY,
  name  text NOT NULL UNIQUE
);

-- A VRS client: provider + product + OS + browser, e.g. Purple (CloudVP / Windows / Chrome).
CREATE TABLE endpoints (
  id           serial PRIMARY KEY,
  provider_id  integer NOT NULL REFERENCES providers(id),
  product      text,
  os           text,
  browser      text,
  label        text NOT NULL UNIQUE,
  active       boolean NOT NULL DEFAULT true
);

-- App / firmware version of an endpoint during a cycle. Keeps history: the newest row wins.
CREATE TABLE endpoint_versions (
  id            serial PRIMARY KEY,
  endpoint_id   integer NOT NULL REFERENCES endpoints(id),
  cycle_id      integer NOT NULL REFERENCES test_cycles(id),
  version       text NOT NULL,
  effective_on  date NOT NULL DEFAULT current_date,
  recorded_by   integer REFERENCES users(id),
  recorded_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX endpoint_versions_lookup ON endpoint_versions (endpoint_id, cycle_id, effective_on DESC);

-- One caller/callee pair to test in a cycle (a cell of the old matrix).
CREATE TABLE vrs_scenarios (
  id                  serial PRIMARY KEY,
  cycle_id            integer NOT NULL REFERENCES test_cycles(id),
  kind                text NOT NULL CHECK (kind IN ('P2P', 'VM')),
  caller_endpoint_id  integer NOT NULL REFERENCES endpoints(id),
  callee_endpoint_id  integer NOT NULL REFERENCES endpoints(id),
  in_scope            boolean NOT NULL DEFAULT true,
  assigned_to         integer REFERENCES users(id),
  sort_order          integer,
  source_sheet        text,
  source_cell         text,
  UNIQUE (cycle_id, kind, caller_endpoint_id, callee_endpoint_id)
);

-- A tester's attempt at a scenario. call_results is the P/F string, one letter per call.
CREATE TABLE vrs_results (
  id                 serial PRIMARY KEY,
  scenario_id        integer NOT NULL REFERENCES vrs_scenarios(id) ON DELETE CASCADE,
  tester_id          integer REFERENCES users(id),
  test_date          date,
  call_results       text CHECK (call_results ~ '^[PF]+$'),
  pass_calls         integer GENERATED ALWAYS AS (coalesce(length(call_results) - length(replace(call_results, 'P', '')), 0)) STORED,
  fail_calls         integer GENERATED ALWAYS AS (coalesce(length(call_results) - length(replace(call_results, 'F', '')), 0)) STORED,
  final_disposition  text CHECK (final_disposition IN ('P', 'F')),
  notes              text,
  created_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX vrs_results_scenario ON vrs_results (scenario_id, created_at DESC);

-- IP CTS: a provider service as named in the test call name, e.g. captioncall_wireline.
CREATE TABLE ipcts_services (
  id             serial PRIMARY KEY,
  service_key    text NOT NULL UNIQUE,
  provider       text,
  platform       text,
  configuration  text
);

CREATE TABLE ipcts_test_calls (
  id                serial PRIMARY KEY,
  cycle_id          integer NOT NULL REFERENCES test_cycles(id),
  test_call_number  integer NOT NULL UNIQUE,
  service_id        integer REFERENCES ipcts_services(id),
  reviewer_id       integer REFERENCES users(id),
  clip_name         text,
  called_at         timestamp,
  ca_id             text,
  call_status       text CHECK (call_status IN ('good', 'bad')),
  issue             text,
  switch_to_ca      boolean,
  notes             text,
  created_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE ipcts_call_owners (
  test_call_id  integer NOT NULL REFERENCES ipcts_test_calls(id) ON DELETE CASCADE,
  user_id       integer NOT NULL REFERENCES users(id),
  PRIMARY KEY (test_call_id, user_id)
);

-- Audit trail: every insert, update and delete on tracked tables.
-- The acting user is read from the "app.user_id" setting, set per transaction by the API.
CREATE TABLE audit_log (
  id          bigserial PRIMARY KEY,
  table_name  text NOT NULL,
  record_id   integer,
  action      text NOT NULL CHECK (action IN ('INSERT', 'UPDATE', 'DELETE')),
  actor_id    integer REFERENCES users(id),
  changed_at  timestamptz NOT NULL DEFAULT now(),
  old_data    jsonb,
  new_data    jsonb
);
CREATE INDEX audit_log_record ON audit_log (table_name, record_id, changed_at DESC);

CREATE FUNCTION audit_row() RETURNS trigger AS $$
DECLARE
  actor integer := nullif(current_setting('app.user_id', true), '')::integer;
  rec_id integer;
BEGIN
  IF TG_OP = 'DELETE' THEN
    rec_id := (to_jsonb(OLD) ->> 'id')::integer;
    INSERT INTO audit_log (table_name, record_id, action, actor_id, old_data)
    VALUES (TG_TABLE_NAME, rec_id, TG_OP, actor, to_jsonb(OLD));
    RETURN OLD;
  END IF;
  rec_id := (to_jsonb(NEW) ->> 'id')::integer;
  IF TG_OP = 'UPDATE' THEN
    IF to_jsonb(OLD) = to_jsonb(NEW) THEN RETURN NEW; END IF;
    INSERT INTO audit_log (table_name, record_id, action, actor_id, old_data, new_data)
    VALUES (TG_TABLE_NAME, rec_id, TG_OP, actor, to_jsonb(OLD), to_jsonb(NEW));
  ELSE
    INSERT INTO audit_log (table_name, record_id, action, actor_id, new_data)
    VALUES (TG_TABLE_NAME, rec_id, TG_OP, actor, to_jsonb(NEW));
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['users', 'test_cycles', 'endpoints', 'endpoint_versions', 'vrs_scenarios',
                           'vrs_results', 'ipcts_services', 'ipcts_test_calls']
  LOOP
    EXECUTE format('CREATE TRIGGER %I_audit AFTER INSERT OR UPDATE OR DELETE ON %I
                    FOR EACH ROW EXECUTE FUNCTION audit_row()', t, t);
  END LOOP;
END $$;
