ALTER TABLE "playlists" ADD COLUMN "is_favorites" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "songs" ADD COLUMN "merged_into_id" uuid;--> statement-breakpoint
ALTER TABLE "songs" ADD CONSTRAINT "songs_merged_into_id_songs_id_fk" FOREIGN KEY ("merged_into_id") REFERENCES "public"."songs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "playlists_favorites_uq" ON "playlists" USING btree ("owner_user_id") WHERE is_favorites;--> statement-breakpoint
CREATE INDEX "songs_merged_into_idx" ON "songs" USING btree ("merged_into_id") WHERE merged_into_id IS NOT NULL;--> statement-breakpoint
ALTER TABLE "playlists" ADD CONSTRAINT "playlists_favorites_ck" CHECK (NOT "playlists"."is_favorites" OR "playlists"."owner_user_id" IS NOT NULL);
--> statement-breakpoint
-- Les comptes existants reçoivent leur playlist « Favoris » (les nouveaux la reçoivent à l'inscription).
INSERT INTO "playlists" ("name", "owner_user_id", "created_by", "is_favorites")
SELECT 'Favoris', "id", "id", true FROM "users" ON CONFLICT DO NOTHING;
