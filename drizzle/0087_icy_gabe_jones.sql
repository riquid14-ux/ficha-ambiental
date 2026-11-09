CREATE TABLE `access_requests` (
	`id` int AUTO_INCREMENT NOT NULL,
	`requestedByUserId` int NOT NULL,
	`requestType` enum('colleague','company') NOT NULL,
	`requestedName` varchar(255) NOT NULL,
	`requestedEmail` varchar(320),
	`requestedCompanyName` varchar(255),
	`requestedCompanyShortName` varchar(50),
	`requestedRole` enum('user','admin','ee','ee_partner','raa','rap','dono_obra','observador','pm'),
	`projectIdsJson` text NOT NULL,
	`reason` text NOT NULL,
	`status` enum('pending','approved','rejected','cancelled') NOT NULL DEFAULT 'pending',
	`reviewNotes` text,
	`reviewedBy` int,
	`reviewedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `access_requests_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `access_requests_requester_idx` ON `access_requests` (`requestedByUserId`);--> statement-breakpoint
CREATE INDEX `access_requests_status_idx` ON `access_requests` (`status`);