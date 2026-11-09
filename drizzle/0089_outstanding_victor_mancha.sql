ALTER TABLE `invitations` ADD `tokenHash` varchar(64);--> statement-breakpoint
ALTER TABLE `invitations` ADD `tokenExpiresAt` bigint;