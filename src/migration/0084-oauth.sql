CREATE TABLE oauth_authorization_code (
	oauth_authorization_code_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
	code_hash CHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
	oauth_client_id VARCHAR(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
	oauth_client_name VARCHAR(200) NOT NULL DEFAULT '',
	employee_id INT UNSIGNED NOT NULL,
	redirect_uri VARCHAR(2000) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
	code_challenge VARCHAR(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
	scope VARCHAR(500) NOT NULL,
	resource VARCHAR(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
	expires_at DATETIME NOT NULL,
	used_at DATETIME DEFAULT NULL,
	created_at DATETIME NOT NULL DEFAULT (UTC_TIMESTAMP()),
	PRIMARY KEY (oauth_authorization_code_id),
	UNIQUE KEY uq_oauth_authorization_code_hash (code_hash)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE oauth_token (
	oauth_token_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
	oauth_authorization_code_id INT UNSIGNED NOT NULL,
	oauth_client_id VARCHAR(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
	oauth_client_name VARCHAR(200) NOT NULL DEFAULT '',
	employee_id INT UNSIGNED NOT NULL,
	scope VARCHAR(500) NOT NULL,
	resource VARCHAR(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
	access_token_hash CHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
	access_token_expires_at DATETIME NOT NULL,
	refresh_token_hash CHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
	refresh_token_expires_at DATETIME NOT NULL,
	rotated_at DATETIME DEFAULT NULL,
	revoked BIT(1) NOT NULL DEFAULT b'0',
	created_at DATETIME NOT NULL DEFAULT (UTC_TIMESTAMP()),
	updated_at DATETIME NOT NULL DEFAULT (UTC_TIMESTAMP()),
	PRIMARY KEY (oauth_token_id),
	UNIQUE KEY uq_oauth_token_access_hash (access_token_hash),
	UNIQUE KEY uq_oauth_token_refresh_hash (refresh_token_hash),
	KEY idx_oauth_token_code (oauth_authorization_code_id),
	KEY idx_oauth_token_employee (employee_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
