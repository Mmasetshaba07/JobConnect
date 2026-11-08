--
-- PostgreSQL database dump
--


-- Dumped from database version 16.10
-- Dumped by pg_dump version 16.10

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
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
-- Name: calling_members; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.calling_members (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    contact_key text NOT NULL,
    name text NOT NULL,
    username text NOT NULL,
    username_key text NOT NULL,
    password_hash text NOT NULL,
    password_salt text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    deactivated boolean DEFAULT false NOT NULL,
    last_active_at timestamp with time zone,
    phone_number text
);


--
-- Name: community_posts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.community_posts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    owner_id uuid NOT NULL,
    client_id text NOT NULL,
    body text NOT NULL,
    is_job boolean DEFAULT true NOT NULL,
    available boolean DEFAULT true NOT NULL,
    likes integer DEFAULT 0 NOT NULL,
    comments integer DEFAULT 0 NOT NULL,
    shares integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: deleted_member_records; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.deleted_member_records (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    deleted_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: member_email_verifications; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.member_email_verifications (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    email text NOT NULL,
    purpose text NOT NULL,
    code_hash text NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    attempts integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    name text,
    username text,
    phone_number text,
    password_hash text,
    password_salt text
);


--
-- Name: member_sessions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.member_sessions (
    token_hash text NOT NULL,
    member_id uuid NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: post_reports; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.post_reports (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    post_id uuid,
    reporter_id uuid,
    post_body text NOT NULL,
    post_author text NOT NULL,
    reporter_username text NOT NULL,
    reason text NOT NULL,
    status text DEFAULT 'pending'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    reviewed_at timestamp with time zone
);


--
-- Name: calling_members calling_members_contact_key_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.calling_members
    ADD CONSTRAINT calling_members_contact_key_unique UNIQUE (contact_key);


--
-- Name: calling_members calling_members_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.calling_members
    ADD CONSTRAINT calling_members_pkey PRIMARY KEY (id);


--
-- Name: calling_members calling_members_username_key_unique; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.calling_members
    ADD CONSTRAINT calling_members_username_key_unique UNIQUE (username_key);


--
-- Name: community_posts community_posts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.community_posts
    ADD CONSTRAINT community_posts_pkey PRIMARY KEY (id);


--
-- Name: deleted_member_records deleted_member_records_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.deleted_member_records
    ADD CONSTRAINT deleted_member_records_pkey PRIMARY KEY (id);


--
-- Name: member_email_verifications member_email_verifications_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.member_email_verifications
    ADD CONSTRAINT member_email_verifications_pkey PRIMARY KEY (id);


--
-- Name: member_sessions member_sessions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.member_sessions
    ADD CONSTRAINT member_sessions_pkey PRIMARY KEY (token_hash);


--
-- Name: post_reports post_reports_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.post_reports
    ADD CONSTRAINT post_reports_pkey PRIMARY KEY (id);


--
-- Name: community_posts_owner_client_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX community_posts_owner_client_unique ON public.community_posts USING btree (owner_id, client_id);


--
-- Name: deleted_member_records_deleted_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX deleted_member_records_deleted_at_idx ON public.deleted_member_records USING btree (deleted_at);


--
-- Name: member_email_verifications_email_purpose_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX member_email_verifications_email_purpose_unique ON public.member_email_verifications USING btree (email, purpose);


--
-- Name: member_email_verifications_expires_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX member_email_verifications_expires_idx ON public.member_email_verifications USING btree (expires_at);


--
-- Name: post_reports_status_created_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX post_reports_status_created_idx ON public.post_reports USING btree (status, created_at);


--
-- Name: community_posts community_posts_owner_id_calling_members_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.community_posts
    ADD CONSTRAINT community_posts_owner_id_calling_members_id_fk FOREIGN KEY (owner_id) REFERENCES public.calling_members(id) ON DELETE CASCADE;


--
-- Name: member_sessions member_sessions_member_id_calling_members_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.member_sessions
    ADD CONSTRAINT member_sessions_member_id_calling_members_id_fk FOREIGN KEY (member_id) REFERENCES public.calling_members(id) ON DELETE CASCADE;


--
-- Name: post_reports post_reports_post_id_community_posts_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.post_reports
    ADD CONSTRAINT post_reports_post_id_community_posts_id_fk FOREIGN KEY (post_id) REFERENCES public.community_posts(id) ON DELETE SET NULL;


--
-- Name: post_reports post_reports_reporter_id_calling_members_id_fk; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.post_reports
    ADD CONSTRAINT post_reports_reporter_id_calling_members_id_fk FOREIGN KEY (reporter_id) REFERENCES public.calling_members(id) ON DELETE SET NULL;


--
-- PostgreSQL database dump complete
--


