ALTER TABLE "song_revisions" ADD COLUMN "published_song_id" uuid;--> statement-breakpoint
ALTER TABLE "song_revisions" ADD CONSTRAINT "song_revisions_published_song_id_songs_id_fk" FOREIGN KEY ("published_song_id") REFERENCES "public"."songs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "suspended_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "suspension_reason" text;--> statement-breakpoint
-- Rattrapage des révisions déjà acceptées. Une correction publie sa propre chanson. Un ajout accepté a créé sa
-- chanson dans la même transaction : `now()` y vaut l'heure de début de transaction, donc `songs.created_at`
-- est exactement `song_revisions.reviewed_at`.
UPDATE "song_revisions" SET "published_song_id" = "song_id"
WHERE "status" = 'approved' AND "song_id" IS NOT NULL;--> statement-breakpoint
UPDATE "song_revisions" r SET "published_song_id" = s."id"
FROM "songs" s
WHERE r."status" = 'approved' AND r."song_id" IS NULL AND s."source" = 'contribution' AND s."created_at" = r."reviewed_at";
