--
-- PostgreSQL database dump
--

\restrict Zhnfyxvu2vVLfiQLo1kR0uGAftC2BH7uSEC24epm6xl968fh3SuvgBI9T2n5L2w

-- Dumped from database version 18.6
-- Dumped by pg_dump version 18.6

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: audit_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.audit_logs (
    id bigint NOT NULL,
    user_id bigint,
    action character varying(100) NOT NULL,
    entity character varying(80),
    entity_id bigint,
    details jsonb,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: audit_logs_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.audit_logs_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: audit_logs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.audit_logs_id_seq OWNED BY public.audit_logs.id;


--
-- Name: emergency_contacts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.emergency_contacts (
    id bigint NOT NULL,
    name character varying(120) NOT NULL,
    department character varying(120),
    phone character varying(30) NOT NULL,
    contact_type character varying(50),
    available boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    source character varying(200),
    is_verified boolean DEFAULT false NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: emergency_contacts_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.emergency_contacts_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: emergency_contacts_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.emergency_contacts_id_seq OWNED BY public.emergency_contacts.id;


--
-- Name: hospitals; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.hospitals (
    id bigint NOT NULL,
    name character varying(200) NOT NULL,
    address text,
    location character varying(120),
    contact_number character varying(30),
    total_beds integer,
    available_beds integer,
    status character varying(30),
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    district character varying(80),
    state character varying(80),
    pincode character varying(6),
    latitude double precision,
    longitude double precision,
    facility_type character varying(40),
    ownership character varying(40),
    source character varying(60) DEFAULT 'admin'::character varying NOT NULL,
    source_record_id character varying(100),
    source_note text,
    is_verified boolean DEFAULT false NOT NULL,
    is_listed boolean DEFAULT true NOT NULL,
    CONSTRAINT hospitals_check CHECK (((available_beds >= 0) AND (available_beds <= total_beds))),
    CONSTRAINT hospitals_coordinates_check CHECK (((latitude IS NULL) = (longitude IS NULL))),
    CONSTRAINT hospitals_latitude_check CHECK (((latitude >= ('-90'::integer)::double precision) AND (latitude <= (90)::double precision))),
    CONSTRAINT hospitals_longitude_check CHECK (((longitude >= ('-180'::integer)::double precision) AND (longitude <= (180)::double precision))),
    CONSTRAINT hospitals_pincode_check CHECK (((pincode)::text ~ '^[1-9][0-9]{5}$'::text)),
    CONSTRAINT hospitals_status_check CHECK (((status)::text = ANY ((ARRAY['available'::character varying, 'limited'::character varying, 'unavailable'::character varying])::text[]))),
    CONSTRAINT hospitals_total_beds_check CHECK ((total_beds >= 0))
);


--
-- Name: hospital_capacity; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.hospital_capacity AS
 SELECT id,
    name,
    location,
    total_beds,
    available_beds,
    (total_beds - available_beds) AS occupied_beds,
        CASE
            WHEN (total_beds = 0) THEN (0)::numeric
            ELSE round(((((total_beds - available_beds))::numeric / (total_beds)::numeric) * (100)::numeric), 2)
        END AS occupancy_percentage,
    status
   FROM public.hospitals;


--
-- Name: hospital_visits; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.hospital_visits (
    id bigint NOT NULL,
    employee_id bigint,
    hospital_id bigint,
    incident_id bigint,
    visit_date timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    diagnosis text,
    status character varying(30) DEFAULT 'active'::character varying NOT NULL,
    CONSTRAINT hospital_visits_status_check CHECK (((status)::text = ANY ((ARRAY['active'::character varying, 'completed'::character varying, 'follow_up'::character varying])::text[])))
);


--
-- Name: hospital_visits_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.hospital_visits_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: hospital_visits_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.hospital_visits_id_seq OWNED BY public.hospital_visits.id;


--
-- Name: hospitals_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.hospitals_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: hospitals_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.hospitals_id_seq OWNED BY public.hospitals.id;


--
-- Name: incidents; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.incidents (
    id bigint NOT NULL,
    employee_id bigint,
    incident_type character varying(80) NOT NULL,
    description text,
    location character varying(200) NOT NULL,
    severity character varying(20) DEFAULT 'medium'::character varying NOT NULL,
    status character varying(30) DEFAULT 'reported'::character varying NOT NULL,
    reported_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    acknowledged_at timestamp with time zone,
    resolved_at timestamp with time zone,
    CONSTRAINT incidents_severity_check CHECK (((severity)::text = ANY ((ARRAY['low'::character varying, 'medium'::character varying, 'high'::character varying, 'critical'::character varying])::text[]))),
    CONSTRAINT incidents_status_check CHECK (((status)::text = ANY ((ARRAY['reported'::character varying, 'acknowledged'::character varying, 'in_progress'::character varying, 'resolved'::character varying, 'cancelled'::character varying])::text[])))
);


--
-- Name: incident_location_summary; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.incident_location_summary AS
 SELECT location,
    count(*) AS incident_count
   FROM public.incidents
  GROUP BY location
  ORDER BY (count(*)) DESC;


--
-- Name: incident_summary; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.incident_summary AS
 SELECT incident_type,
    severity,
    status,
    count(*) AS incident_count
   FROM public.incidents
  GROUP BY incident_type, severity, status;


--
-- Name: incidents_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.incidents_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: incidents_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.incidents_id_seq OWNED BY public.incidents.id;


--
-- Name: medical_requests; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.medical_requests (
    id bigint NOT NULL,
    employee_id bigint,
    hospital_id bigint,
    incident_id bigint,
    request_type character varying(80) NOT NULL,
    priority character varying(20) DEFAULT 'normal'::character varying NOT NULL,
    status character varying(30) DEFAULT 'open'::character varying NOT NULL,
    notes text,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    completed_at timestamp with time zone,
    CONSTRAINT medical_requests_priority_check CHECK (((priority)::text = ANY ((ARRAY['low'::character varying, 'normal'::character varying, 'high'::character varying, 'critical'::character varying])::text[]))),
    CONSTRAINT medical_requests_status_check CHECK (((status)::text = ANY ((ARRAY['open'::character varying, 'assigned'::character varying, 'in_progress'::character varying, 'completed'::character varying, 'cancelled'::character varying])::text[])))
);


--
-- Name: medical_requests_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.medical_requests_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: medical_requests_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.medical_requests_id_seq OWNED BY public.medical_requests.id;


--
-- Name: schema_migrations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.schema_migrations (
    name text NOT NULL,
    applied_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.users (
    id bigint NOT NULL,
    firebase_uid character varying(128) NOT NULL,
    employee_id character varying(50),
    name character varying(120) NOT NULL,
    email character varying(255) NOT NULL,
    role character varying(30) DEFAULT 'employee'::character varying NOT NULL,
    department character varying(120),
    location character varying(120),
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT users_role_check CHECK (((role)::text = ANY ((ARRAY['employee'::character varying, 'admin'::character varying, 'medical_staff'::character varying])::text[])))
);


--
-- Name: users_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.users_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: users_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.users_id_seq OWNED BY public.users.id;


--
-- Name: audit_logs id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit_logs ALTER COLUMN id SET DEFAULT nextval('public.audit_logs_id_seq'::regclass);


--
-- Name: emergency_contacts id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.emergency_contacts ALTER COLUMN id SET DEFAULT nextval('public.emergency_contacts_id_seq'::regclass);


--
-- Name: hospital_visits id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.hospital_visits ALTER COLUMN id SET DEFAULT nextval('public.hospital_visits_id_seq'::regclass);


--
-- Name: hospitals id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.hospitals ALTER COLUMN id SET DEFAULT nextval('public.hospitals_id_seq'::regclass);


--
-- Name: incidents id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.incidents ALTER COLUMN id SET DEFAULT nextval('public.incidents_id_seq'::regclass);


--
-- Name: medical_requests id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.medical_requests ALTER COLUMN id SET DEFAULT nextval('public.medical_requests_id_seq'::regclass);


--
-- Name: users id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users ALTER COLUMN id SET DEFAULT nextval('public.users_id_seq'::regclass);


--
-- Name: audit_logs audit_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit_logs
    ADD CONSTRAINT audit_logs_pkey PRIMARY KEY (id);


--
-- Name: emergency_contacts emergency_contacts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.emergency_contacts
    ADD CONSTRAINT emergency_contacts_pkey PRIMARY KEY (id);


--
-- Name: hospital_visits hospital_visits_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.hospital_visits
    ADD CONSTRAINT hospital_visits_pkey PRIMARY KEY (id);


--
-- Name: hospitals hospitals_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.hospitals
    ADD CONSTRAINT hospitals_pkey PRIMARY KEY (id);


--
-- Name: hospitals hospitals_source_record_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.hospitals
    ADD CONSTRAINT hospitals_source_record_key UNIQUE (source, source_record_id);


--
-- Name: incidents incidents_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.incidents
    ADD CONSTRAINT incidents_pkey PRIMARY KEY (id);


--
-- Name: medical_requests medical_requests_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.medical_requests
    ADD CONSTRAINT medical_requests_pkey PRIMARY KEY (id);


--
-- Name: schema_migrations schema_migrations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.schema_migrations
    ADD CONSTRAINT schema_migrations_pkey PRIMARY KEY (name);


--
-- Name: users users_email_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_email_key UNIQUE (email);


--
-- Name: users users_employee_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_employee_id_key UNIQUE (employee_id);


--
-- Name: users users_firebase_uid_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_firebase_uid_key UNIQUE (firebase_uid);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: idx_audit_logs_created_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_audit_logs_created_at ON public.audit_logs USING btree (created_at);


--
-- Name: idx_hospital_visits_hospital; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_hospital_visits_hospital ON public.hospital_visits USING btree (hospital_id);


--
-- Name: idx_hospitals_coordinates; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_hospitals_coordinates ON public.hospitals USING btree (latitude, longitude) WHERE is_listed;


--
-- Name: idx_hospitals_district_type; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_hospitals_district_type ON public.hospitals USING btree (district, facility_type) WHERE is_listed;


--
-- Name: idx_incidents_location; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_incidents_location ON public.incidents USING btree (location);


--
-- Name: idx_incidents_reported_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_incidents_reported_at ON public.incidents USING btree (reported_at);


--
-- Name: idx_incidents_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_incidents_status ON public.incidents USING btree (status);


--
-- Name: idx_incidents_type; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_incidents_type ON public.incidents USING btree (incident_type);


--
-- Name: idx_medical_requests_hospital; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_medical_requests_hospital ON public.medical_requests USING btree (hospital_id);


--
-- Name: idx_medical_requests_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_medical_requests_status ON public.medical_requests USING btree (status);


--
-- Name: audit_logs audit_logs_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit_logs
    ADD CONSTRAINT audit_logs_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: hospital_visits hospital_visits_employee_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.hospital_visits
    ADD CONSTRAINT hospital_visits_employee_id_fkey FOREIGN KEY (employee_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: hospital_visits hospital_visits_hospital_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.hospital_visits
    ADD CONSTRAINT hospital_visits_hospital_id_fkey FOREIGN KEY (hospital_id) REFERENCES public.hospitals(id) ON DELETE SET NULL;


--
-- Name: hospital_visits hospital_visits_incident_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.hospital_visits
    ADD CONSTRAINT hospital_visits_incident_id_fkey FOREIGN KEY (incident_id) REFERENCES public.incidents(id) ON DELETE SET NULL;


--
-- Name: incidents incidents_employee_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.incidents
    ADD CONSTRAINT incidents_employee_id_fkey FOREIGN KEY (employee_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: medical_requests medical_requests_employee_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.medical_requests
    ADD CONSTRAINT medical_requests_employee_id_fkey FOREIGN KEY (employee_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: medical_requests medical_requests_hospital_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.medical_requests
    ADD CONSTRAINT medical_requests_hospital_id_fkey FOREIGN KEY (hospital_id) REFERENCES public.hospitals(id) ON DELETE SET NULL;


--
-- Name: medical_requests medical_requests_incident_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.medical_requests
    ADD CONSTRAINT medical_requests_incident_id_fkey FOREIGN KEY (incident_id) REFERENCES public.incidents(id) ON DELETE SET NULL;


--
-- PostgreSQL database dump complete
--

\unrestrict Zhnfyxvu2vVLfiQLo1kR0uGAftC2BH7uSEC24epm6xl968fh3SuvgBI9T2n5L2w

