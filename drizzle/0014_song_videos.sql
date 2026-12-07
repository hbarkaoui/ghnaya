CREATE TABLE "song_videos" (
	"song_id" uuid PRIMARY KEY NOT NULL,
	"video_id" text,
	"manual" boolean DEFAULT false NOT NULL,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "song_videos" ADD CONSTRAINT "song_videos_song_id_songs_id_fk" FOREIGN KEY ("song_id") REFERENCES "public"."songs"("id") ON DELETE cascade ON UPDATE no action;