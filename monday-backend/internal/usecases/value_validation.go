package usecases

import (
	"context"
	"fmt"
	"strconv"
	"strings"
	"time"

	"friday/internal/entities"
	"friday/internal/lib"
)

// validateValues valida e normaliza os valores de células enviados pelo
// cliente antes de gravar no JSON do item.
//
// Regras:
//   - a chave precisa ser o id numérico de uma coluna existente DESTE board;
//   - nil sempre é aceito (limpa o valor);
//   - cada tipo tem sua validação estrutural (número é número, data é data...);
//   - status/priority precisam corresponder a uma opção cadastrada da coluna;
//   - campos de texto rico/links são sanitizados contra XSS.
//
// Retorna o mapa normalizado (mesmo shape, valores possivelmente ajustados).
func (uc *BoardUseCase) validateValues(ctx context.Context, boardID int, values map[string]interface{}) (map[string]interface{}, error) {
	if len(values) == 0 {
		return values, nil
	}
	columns, err := uc.boardRepo.ListColumns(ctx, boardID)
	if err != nil {
		return nil, fmt.Errorf("failed to list columns: %w", err)
	}
	byID := make(map[string]*entities.Column, len(columns))
	for _, c := range columns {
		byID[strconv.Itoa(c.ID)] = c
	}

	normalized := make(map[string]interface{}, len(values))
	for key, raw := range values {
		col, ok := byID[key]
		if !ok {
			return nil, fmt.Errorf("invalid_column")
		}
		if raw == nil {
			normalized[key] = nil
			continue
		}
		val, vErr := uc.validateValueForColumn(ctx, col, raw)
		if vErr != nil {
			return nil, vErr
		}
		normalized[key] = val
	}
	return normalized, nil
}

func invalidValue(col *entities.Column) error {
	return fmt.Errorf("invalid_value: valor inválido para a coluna %q (%s)", col.Title, col.Type)
}

func (uc *BoardUseCase) validateValueForColumn(ctx context.Context, col *entities.Column, raw interface{}) (interface{}, error) {
	switch col.Type {

	case entities.ColumnNumber:
		switch v := raw.(type) {
		case float64:
			return v, nil
		case string:
			if strings.TrimSpace(v) == "" {
				return nil, nil
			}
			if _, err := strconv.ParseFloat(strings.ReplaceAll(v, ",", "."), 64); err != nil {
				return nil, invalidValue(col)
			}
			return v, nil
		default:
			return nil, invalidValue(col)
		}

	case entities.ColumnDate:
		s, ok := raw.(string)
		if !ok {
			return nil, invalidValue(col)
		}
		if s == "" {
			return nil, nil
		}
		if _, err := time.Parse("2006-01-02", s); err != nil {
			return nil, invalidValue(col)
		}
		return s, nil

	case entities.ColumnConfirmation:
		if _, ok := raw.(bool); !ok {
			return nil, invalidValue(col)
		}
		return raw, nil

	case entities.ColumnRating:
		f, ok := raw.(float64)
		if !ok || f < 0 || f > 5 {
			return nil, invalidValue(col)
		}
		return raw, nil

	case entities.ColumnHour:
		if _, ok := raw.(float64); !ok {
			return nil, invalidValue(col)
		}
		return raw, nil

	case entities.ColumnStatus, entities.ColumnPriority:
		s, ok := raw.(string)
		if !ok {
			return nil, invalidValue(col)
		}
		if s == "" {
			return nil, nil
		}
		// O rótulo precisa existir entre as opções cadastradas da coluna.
		opts, err := uc.boardRepo.ListStatusOptions(ctx, col.ID)
		if err != nil {
			return nil, fmt.Errorf("failed to list status options: %w", err)
		}
		for _, o := range opts {
			if o.Label == s {
				return s, nil
			}
		}
		return nil, invalidValue(col)

	case entities.ColumnDropdown:
		// Multi-select: array de strings (aceita string única por compat).
		switch v := raw.(type) {
		case string:
			return v, nil
		case []interface{}:
			for _, item := range v {
				if _, ok := item.(string); !ok {
					return nil, invalidValue(col)
				}
			}
			return v, nil
		default:
			return nil, invalidValue(col)
		}

	case entities.ColumnPerson:
		// Uma pessoa (string) ou várias (array de strings/números).
		switch v := raw.(type) {
		case string:
			return v, nil
		case []interface{}:
			for _, item := range v {
				switch item.(type) {
				case string, float64:
				default:
					return nil, invalidValue(col)
				}
			}
			return v, nil
		default:
			return nil, invalidValue(col)
		}

	case entities.ColumnFile:
		arr, ok := raw.([]interface{})
		if !ok {
			return nil, invalidValue(col)
		}
		for _, item := range arr {
			if _, ok := item.(float64); !ok {
				return nil, invalidValue(col)
			}
		}
		return arr, nil

	case entities.ColumnTimeline:
		m, ok := raw.(map[string]interface{})
		if !ok {
			return nil, invalidValue(col)
		}
		for _, k := range []string{"start", "end"} {
			if v, exists := m[k]; exists && v != nil {
				s, isStr := v.(string)
				if !isStr {
					return nil, invalidValue(col)
				}
				if s != "" {
					if _, err := time.Parse("2006-01-02", s); err != nil {
						return nil, invalidValue(col)
					}
				}
			}
		}
		return m, nil

	case entities.ColumnLink:
		s, ok := raw.(string)
		if !ok {
			return nil, invalidValue(col)
		}
		// Bloqueia schemes perigosos (javascript:, data:, ...).
		if s != "" && lib.SanitizeHref(s) == "" {
			return nil, invalidValue(col)
		}
		return s, nil

	case entities.ColumnEmail:
		s, ok := raw.(string)
		if !ok {
			return nil, invalidValue(col)
		}
		if s != "" && (!strings.Contains(s, "@") || strings.ContainsAny(s, " \t\n")) {
			return nil, invalidValue(col)
		}
		return s, nil

	case entities.ColumnLongText, entities.ColumnCreativeBrief:
		s, ok := raw.(string)
		if !ok {
			return nil, invalidValue(col)
		}
		// Texto rico: sanitiza HTML no servidor.
		return lib.SanitizeHTML(s), nil

	case entities.ColumnNotes:
		if _, ok := raw.([]interface{}); !ok {
			return nil, invalidValue(col)
		}
		return raw, nil

	case entities.ColumnLocation:
		if _, ok := raw.(map[string]interface{}); !ok {
			return nil, invalidValue(col)
		}
		return raw, nil

	default:
		// Demais tipos textuais (text, phone, country, world_clock, doc,
		// connect_boards, ai, auto_id...): aceita string simples.
		if _, ok := raw.(string); !ok {
			return nil, invalidValue(col)
		}
		return raw, nil
	}
}
