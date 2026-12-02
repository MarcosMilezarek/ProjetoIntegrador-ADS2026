-- Acrescenta os códigos do catálogo por regime e mantém os códigos e registros anteriores.
ALTER TABLE documento MODIFY COLUMN tipo ENUM(
    'rg', 'cpf', 'ctps', 'titulo_eleitor', 'comprovante_residencia',
    'comprovante_escolaridade', 'foto_3x4', 'pis_pasep', 'certidao_nascimento_casamento',
    'dados_bancarios', 'certificado_reservista', 'comprovante_cnpj', 'ato_constitutivo',
    'declaracao_matricula', 'termo_compromisso_estagio'
) NULL;
