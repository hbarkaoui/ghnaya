CREATE TYPE "public"."admin_target" AS ENUM('user', 'song', 'artist');--> statement-breakpoint
CREATE TYPE "public"."admin_via" AS ENUM('dashboard', 'cli');--> statement-breakpoint
CREATE TABLE "admin_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_id" uuid,
	"via" "admin_via" NOT NULL,
	"action" text NOT NULL,
	"target_type" "admin_target" NOT NULL,
	"target_id" uuid,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "admin_events" ADD CONSTRAINT "admin_events_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "admin_events_date_idx" ON "admin_events" USING btree ("created_at");