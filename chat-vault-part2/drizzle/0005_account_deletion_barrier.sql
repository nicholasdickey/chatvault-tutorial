-- Minimal suppression ledger: no email, profile, saved content or embedding.
CREATE TABLE "chatvault_deleted_identities" (
  "user_id" text PRIMARY KEY,
  "request_id" uuid NOT NULL,
  "deleted_at" timestamp NOT NULL DEFAULT now()
);--> statement-breakpoint
CREATE FUNCTION chatvault_assert_writable_identity(identity_id text) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  IF identity_id IS NULL THEN RETURN; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('chatvault-owner:' || identity_id, 0));
  IF EXISTS (SELECT 1 FROM chatvault_deleted_identities WHERE user_id = identity_id) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Vault access has been deleted';
  END IF;
END;
$$;--> statement-breakpoint
CREATE FUNCTION chatvault_guard_owner_write() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- Check the old owner too: an update cannot move content out of a deleted scope.
  IF TG_OP = 'UPDATE' THEN PERFORM chatvault_assert_writable_identity(OLD.user_id); END IF;
  PERFORM chatvault_assert_writable_identity(NEW.user_id);
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER chats_deletion_guard BEFORE INSERT OR UPDATE ON chats FOR EACH ROW EXECUTE FUNCTION chatvault_guard_owner_write();--> statement-breakpoint
CREATE TRIGGER topics_deletion_guard BEFORE INSERT OR UPDATE ON topics FOR EACH ROW EXECUTE FUNCTION chatvault_guard_owner_write();--> statement-breakpoint
CREATE TRIGGER save_jobs_deletion_guard BEFORE INSERT OR UPDATE ON chat_save_jobs FOR EACH ROW EXECUTE FUNCTION chatvault_guard_owner_write();--> statement-breakpoint
CREATE FUNCTION chatvault_guard_merge_write() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- Consistent lock order for the two identities avoids writer/writer deadlocks.
  PERFORM chatvault_assert_writable_identity(LEAST(NEW.from_user_id, NEW.to_user_id));
  PERFORM chatvault_assert_writable_identity(GREATEST(NEW.from_user_id, NEW.to_user_id));
  IF TG_OP = 'UPDATE' THEN
    PERFORM chatvault_assert_writable_identity(OLD.from_user_id);
    PERFORM chatvault_assert_writable_identity(OLD.to_user_id);
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER user_merges_deletion_guard BEFORE INSERT OR UPDATE ON user_id_merges FOR EACH ROW EXECUTE FUNCTION chatvault_guard_merge_write();
