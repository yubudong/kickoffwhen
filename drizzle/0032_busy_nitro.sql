CREATE TABLE "achievement_reward_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"child_id" uuid NOT NULL,
	"request_id" uuid NOT NULL,
	"command_id" uuid NOT NULL,
	"input_fingerprint" text NOT NULL,
	"action" text NOT NULL,
	"round" integer NOT NULL,
	"guardian_id" uuid,
	"note" text DEFAULT '' NOT NULL,
	"coins" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "achievement_event_command_unique" UNIQUE("family_id","child_id","command_id"),
	CONSTRAINT "achievement_event_rules_check" CHECK ("achievement_reward_events"."action" in ('create','save','submit','withdraw','approved','needs_info','rejected') and "achievement_reward_events"."round">=0 and "achievement_reward_events"."coins" between 0 and 10000)
);
--> statement-breakpoint
CREATE TABLE "achievement_reward_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"child_id" uuid NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"round" integer DEFAULT 0 NOT NULL,
	"content" jsonb NOT NULL,
	"coins" integer DEFAULT 0 NOT NULL,
	"review_note" text DEFAULT '' NOT NULL,
	"reviewed_by" uuid,
	"reward_entry_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"submitted_at" timestamp with time zone,
	"reviewed_at" timestamp with time zone,
	CONSTRAINT "achievement_reward_requests_reward_entry_id_unique" UNIQUE("reward_entry_id"),
	CONSTRAINT "achievement_request_scope_unique" UNIQUE("family_id","child_id","id"),
	CONSTRAINT "achievement_request_state_check" CHECK ("achievement_reward_requests"."status" in ('draft','pending','needs_info','approved','rejected') and "achievement_reward_requests"."revision">0 and "achievement_reward_requests"."round">=0 and (("achievement_reward_requests"."status"='approved' and "achievement_reward_requests"."coins" between 1 and 10000 and "achievement_reward_requests"."reward_entry_id" is not null and "achievement_reward_requests"."reviewed_by" is not null) or ("achievement_reward_requests"."status"<>'approved' and "achievement_reward_requests"."coins"=0 and "achievement_reward_requests"."reward_entry_id" is null)))
);
--> statement-breakpoint
CREATE TABLE "achievement_reward_submissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"child_id" uuid NOT NULL,
	"request_id" uuid NOT NULL,
	"round" integer NOT NULL,
	"content" jsonb NOT NULL,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "achievement_submission_round_unique" UNIQUE("request_id","round"),
	CONSTRAINT "achievement_submission_round_check" CHECK ("achievement_reward_submissions"."round">0)
);
--> statement-breakpoint
CREATE TABLE "achievement_reward_uploads" (
	"id" uuid PRIMARY KEY NOT NULL,
	"family_id" uuid NOT NULL,
	"child_id" uuid NOT NULL,
	"request_id" uuid NOT NULL,
	"command_id" uuid NOT NULL,
	"sha256" text NOT NULL,
	"mime_type" text NOT NULL,
	"byte_size" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "achievement_upload_command_unique" UNIQUE("request_id","command_id"),
	CONSTRAINT "achievement_upload_file_check" CHECK ("achievement_reward_uploads"."mime_type"='image/jpeg' and "achievement_reward_uploads"."byte_size" between 1 and 8388608 and "achievement_reward_uploads"."sha256" ~ '^[a-f0-9]{64}$')
);
--> statement-breakpoint
ALTER TABLE "achievement_reward_events" ADD CONSTRAINT "achievement_event_scope_fk" FOREIGN KEY ("family_id","child_id","request_id") REFERENCES "public"."achievement_reward_requests"("family_id","child_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "achievement_reward_events" ADD CONSTRAINT "achievement_event_parent_scope_fk" FOREIGN KEY ("family_id","guardian_id") REFERENCES "public"."guardians"("family_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "achievement_reward_requests" ADD CONSTRAINT "achievement_reward_requests_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "achievement_reward_requests" ADD CONSTRAINT "achievement_reward_requests_reward_entry_id_growth_entries_id_fk" FOREIGN KEY ("reward_entry_id") REFERENCES "public"."growth_entries"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "achievement_reward_requests" ADD CONSTRAINT "achievement_child_scope_fk" FOREIGN KEY ("family_id","child_id") REFERENCES "public"."children"("family_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "achievement_reward_requests" ADD CONSTRAINT "achievement_parent_scope_fk" FOREIGN KEY ("family_id","reviewed_by") REFERENCES "public"."guardians"("family_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "achievement_reward_submissions" ADD CONSTRAINT "achievement_submission_scope_fk" FOREIGN KEY ("family_id","child_id","request_id") REFERENCES "public"."achievement_reward_requests"("family_id","child_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "achievement_reward_uploads" ADD CONSTRAINT "achievement_upload_scope_fk" FOREIGN KEY ("family_id","child_id","request_id") REFERENCES "public"."achievement_reward_requests"("family_id","child_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "achievement_family_status_idx" ON "achievement_reward_requests" USING btree ("family_id","status","updated_at");--> statement-breakpoint
CREATE INDEX "achievement_child_status_idx" ON "achievement_reward_requests" USING btree ("family_id","child_id","status");