-- Migration 026: controle do wizard de cadastro (onboarding) e anos de experiencia fracionarios.
-- Idempotente: as colunas so sao adicionadas se ainda nao existirem.

SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Profissionais' AND COLUMN_NAME = 'onboarding_etapa');
SET @s := IF(@c = 0, 'ALTER TABLE `Profissionais` ADD COLUMN `onboarding_etapa` TINYINT UNSIGNED NOT NULL DEFAULT 0', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

SET @c := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Profissionais' AND COLUMN_NAME = 'onboarding_concluido');
SET @s := IF(@c = 0, 'ALTER TABLE `Profissionais` ADD COLUMN `onboarding_concluido` TINYINT(1) NOT NULL DEFAULT 0', 'SELECT 1');
PREPARE st FROM @s; EXECUTE st; DEALLOCATE PREPARE st;

-- Faixas de tempo do wizard usam 0,5 ano: a coluna precisa aceitar decimal.
ALTER TABLE `Habilidades_Profissional`
  MODIFY COLUMN `tempo_experiencia_anos` DECIMAL(3,1) NULL;
