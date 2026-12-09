-- 資安技能學院：每位訪客一個沙盒（示範資料各自獨立），所有資料表都掛在沙盒底下，沙盒刪除時連鎖刪除

CREATE TABLE sandboxes (
  id CHAR(22) NOT NULL PRIMARY KEY,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_seen_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ip_hash CHAR(16) NOT NULL,
  KEY idx_last_seen (last_seen_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE counters (
  k VARCHAR(20) NOT NULL PRIMARY KEY,
  n BIGINT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE users (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  sandbox_id CHAR(22) NOT NULL,
  email VARCHAR(120) NOT NULL,
  name VARCHAR(20) NOT NULL,
  phone VARCHAR(16) NOT NULL DEFAULT '',
  org VARCHAR(40) NOT NULL DEFAULT '',
  job_title VARCHAR(30) NOT NULL DEFAULT '',
  org_type VARCHAR(10) NOT NULL DEFAULT '',
  password_hash VARCHAR(80) NOT NULL,
  role VARCHAR(8) NOT NULL DEFAULT 'student',
  status VARCHAR(10) NOT NULL DEFAULT 'active',
  verified TINYINT NOT NULL DEFAULT 0,
  verify_token CHAR(43) NULL,
  reset_token CHAR(43) NULL,
  reset_expires DATETIME NULL,
  token_version INT NOT NULL DEFAULT 0,
  failed_attempts TINYINT NOT NULL DEFAULT 0,
  locked_until DATETIME NULL,
  last_login_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_user_email (sandbox_id, email),
  KEY idx_users_role (sandbox_id, role),
  CONSTRAINT fk_users_sandbox FOREIGN KEY (sandbox_id) REFERENCES sandboxes (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE teachers (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  sandbox_id CHAR(22) NOT NULL,
  name VARCHAR(20) NOT NULL,
  title VARCHAR(40) NOT NULL,
  org VARCHAR(40) NOT NULL,
  expertise VARCHAR(80) NOT NULL,
  bio VARCHAR(400) NOT NULL,
  certs JSON NOT NULL,
  tone TINYINT NOT NULL DEFAULT 0,
  KEY idx_teachers_sbx (sandbox_id),
  CONSTRAINT fk_teachers_sandbox FOREIGN KEY (sandbox_id) REFERENCES sandboxes (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE courses (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  sandbox_id CHAR(22) NOT NULL,
  code VARCHAR(12) NOT NULL,
  title VARCHAR(60) NOT NULL,
  category VARCHAR(10) NOT NULL,
  mode VARCHAR(8) NOT NULL,
  level VARCHAR(6) NOT NULL,
  hours DECIMAL(5,1) NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  deadline DATE NOT NULL,
  location VARCHAR(60) NOT NULL,
  capacity SMALLINT NOT NULL,
  teacher_ids JSON NOT NULL,
  summary VARCHAR(160) NOT NULL,
  intro TEXT NOT NULL,
  chapters JSON NOT NULL,
  notes TEXT NOT NULL,
  quiz JSON NOT NULL,
  tags JSON NOT NULL,
  cover TINYINT NOT NULL DEFAULT 0,
  status VARCHAR(10) NOT NULL DEFAULT 'published',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NULL,
  UNIQUE KEY uq_course_code (sandbox_id, code),
  KEY idx_courses_list (sandbox_id, status, start_date),
  CONSTRAINT fk_courses_sandbox FOREIGN KEY (sandbox_id) REFERENCES sandboxes (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE enrollments (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  sandbox_id CHAR(22) NOT NULL,
  course_id INT NOT NULL,
  user_id INT NOT NULL,
  status VARCHAR(10) NOT NULL DEFAULT 'pending',
  motive VARCHAR(200) NOT NULL DEFAULT '',
  note VARCHAR(200) NULL,
  progress TINYINT NOT NULL DEFAULT 0,
  lessons_done JSON NOT NULL,
  attendance JSON NOT NULL,
  quiz_score TINYINT NULL,
  quiz_tries TINYINT NOT NULL DEFAULT 0,
  survey JSON NULL,
  completed_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  decided_at DATETIME NULL,
  UNIQUE KEY uq_enroll (course_id, user_id),
  KEY idx_enroll_user (user_id),
  KEY idx_enroll_sbx (sandbox_id, status),
  CONSTRAINT fk_enroll_sandbox FOREIGN KEY (sandbox_id) REFERENCES sandboxes (id) ON DELETE CASCADE,
  CONSTRAINT fk_enroll_course FOREIGN KEY (course_id) REFERENCES courses (id) ON DELETE CASCADE,
  CONSTRAINT fk_enroll_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE news (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  sandbox_id CHAR(22) NOT NULL,
  category VARCHAR(8) NOT NULL,
  title VARCHAR(80) NOT NULL,
  summary VARCHAR(200) NOT NULL,
  body TEXT NOT NULL,
  pinned TINYINT NOT NULL DEFAULT 0,
  status VARCHAR(10) NOT NULL DEFAULT 'published',
  views INT NOT NULL DEFAULT 0,
  published_at DATETIME NOT NULL,
  KEY idx_news_list (sandbox_id, status, published_at),
  CONSTRAINT fk_news_sandbox FOREIGN KEY (sandbox_id) REFERENCES sandboxes (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE faqs (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  sandbox_id CHAR(22) NOT NULL,
  category VARCHAR(8) NOT NULL,
  q VARCHAR(120) NOT NULL,
  a TEXT NOT NULL,
  sort SMALLINT NOT NULL DEFAULT 0,
  KEY idx_faqs (sandbox_id, sort),
  CONSTRAINT fk_faqs_sandbox FOREIGN KEY (sandbox_id) REFERENCES sandboxes (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE messages (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  sandbox_id CHAR(22) NOT NULL,
  name VARCHAR(20) NOT NULL,
  email VARCHAR(120) NOT NULL,
  phone VARCHAR(16) NOT NULL DEFAULT '',
  topic VARCHAR(10) NOT NULL,
  content VARCHAR(800) NOT NULL,
  status VARCHAR(10) NOT NULL DEFAULT 'new',
  reply VARCHAR(800) NULL,
  replied_by INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  replied_at DATETIME NULL,
  KEY idx_msg (sandbox_id, status, created_at),
  CONSTRAINT fk_msg_sandbox FOREIGN KEY (sandbox_id) REFERENCES sandboxes (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE admin_logs (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  sandbox_id CHAR(22) NOT NULL,
  user_id INT NULL,
  action VARCHAR(16) NOT NULL,
  target VARCHAR(60) NOT NULL,
  detail VARCHAR(200) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_logs (sandbox_id, created_at),
  CONSTRAINT fk_logs_sandbox FOREIGN KEY (sandbox_id) REFERENCES sandboxes (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
