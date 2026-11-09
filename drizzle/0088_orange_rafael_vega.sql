ALTER TABLE `access_requests` ADD `requesterCompanyId` int;--> statement-breakpoint
ALTER TABLE `access_requests` ADD `approvedCompanyId` int;--> statement-breakpoint
ALTER TABLE `access_requests` ADD `approvedRole` varchar(30);--> statement-breakpoint
ALTER TABLE `access_requests` ADD `approvedProjectIdsJson` text;--> statement-breakpoint
ALTER TABLE `access_requests` ADD `invitationId` int;--> statement-breakpoint
ALTER TABLE `access_requests` ADD `emailStatus` enum('not_sent','sending','sent','failed','disabled') DEFAULT 'not_sent' NOT NULL;--> statement-breakpoint
ALTER TABLE `access_requests` ADD `emailAttemptAt` bigint;--> statement-breakpoint
ALTER TABLE `access_requests` ADD `notificationReadAt` bigint;--> statement-breakpoint
ALTER TABLE `invitations` ADD `projectIdsJson` text;--> statement-breakpoint
ALTER TABLE `invitations` ADD `accessRequestId` int;--> statement-breakpoint
ALTER TABLE `invitations` ADD CONSTRAINT `invitations_access_request_unique` UNIQUE(`accessRequestId`);