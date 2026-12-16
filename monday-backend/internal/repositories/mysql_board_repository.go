package repositories

import (
	"context"
	"errors"

	"friday/internal/entities"
	"friday/internal/interfaces"

	"gorm.io/gorm"
)

type mysqlBoardRepository struct {
	db *gorm.DB
}

func NewMySQLBoardRepository(db *gorm.DB) interfaces.BoardRepositoryInterface {
	return &mysqlBoardRepository{db: db}
}

// ----- Board -----

func (r *mysqlBoardRepository) CreateBoard(ctx context.Context, board *entities.Board) (*entities.Board, error) {
	if err := r.db.WithContext(ctx).Create(board).Error; err != nil {
		return nil, err
	}
	return board, nil
}

func (r *mysqlBoardRepository) GetBoard(ctx context.Context, id int) (*entities.Board, error) {
	var b entities.Board
	err := r.db.WithContext(ctx).First(&b, id).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, nil
		}
		return nil, err
	}
	return &b, nil
}

func (r *mysqlBoardRepository) ListBoardsByWorkspace(ctx context.Context, workspaceID int) ([]*entities.Board, error) {
	var list []*entities.Board
	err := r.db.WithContext(ctx).
		Where("workspace_id = ? AND archived_at IS NULL", workspaceID).
		Order("created_at ASC").
		Find(&list).Error
	return list, err
}

func (r *mysqlBoardRepository) ListBoardsByAccount(ctx context.Context, accountID int) ([]*entities.Board, error) {
	var list []*entities.Board
	err := r.db.WithContext(ctx).
		Where("account_id = ? AND archived_at IS NULL", accountID).
		Order("created_at ASC").
		Find(&list).Error
	return list, err
}

// ListArchivedBoardsByAccount lista boards arquivados (para restaurar).
func (r *mysqlBoardRepository) ListArchivedBoardsByAccount(ctx context.Context, accountID int) ([]*entities.Board, error) {
	var list []*entities.Board
	err := r.db.WithContext(ctx).
		Where("account_id = ? AND archived_at IS NOT NULL", accountID).
		Order("archived_at DESC").
		Find(&list).Error
	return list, err
}

// ListArchivedItems lista itens arquivados de um board (para restaurar).
func (r *mysqlBoardRepository) ListArchivedItems(ctx context.Context, boardID int) ([]*entities.Item, error) {
	var list []*entities.Item
	err := r.db.WithContext(ctx).
		Where("board_id = ? AND archived_at IS NOT NULL", boardID).
		Order("archived_at DESC").
		Find(&list).Error
	return list, err
}

func (r *mysqlBoardRepository) UpdateBoard(ctx context.Context, board *entities.Board) (*entities.Board, error) {
	if err := r.db.WithContext(ctx).Save(board).Error; err != nil {
		return nil, err
	}
	return board, nil
}

func (r *mysqlBoardRepository) DeleteBoard(ctx context.Context, id int) error {
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("board_id = ?", id).Delete(&entities.Item{}).Error; err != nil {
			return err
		}
		if err := tx.Where("board_id = ?", id).Delete(&entities.Column{}).Error; err != nil {
			return err
		}
		if err := tx.Where("board_id = ?", id).Delete(&entities.Group{}).Error; err != nil {
			return err
		}
		if err := tx.Where("board_id = ?", id).Delete(&entities.BoardView{}).Error; err != nil {
			return err
		}
		return tx.Delete(&entities.Board{}, id).Error
	})
}

// ----- Group -----

func (r *mysqlBoardRepository) CreateGroup(ctx context.Context, group *entities.Group) (*entities.Group, error) {
	if err := r.db.WithContext(ctx).Create(group).Error; err != nil {
		return nil, err
	}
	return group, nil
}

func (r *mysqlBoardRepository) ListGroups(ctx context.Context, boardID int) ([]*entities.Group, error) {
	var list []*entities.Group
	err := r.db.WithContext(ctx).
		Where("board_id = ?", boardID).
		Order("position ASC, id ASC").
		Find(&list).Error
	return list, err
}

func (r *mysqlBoardRepository) GetGroup(ctx context.Context, id int) (*entities.Group, error) {
	var group *entities.Group
	err := r.db.WithContext(ctx).Where("id = ?", id).First(&group).Error
	return group, err
}

func (r *mysqlBoardRepository) UpdateGroup(ctx context.Context, group *entities.Group) (*entities.Group, error) {
	if err := r.db.WithContext(ctx).Model(group).Updates(group).Error; err != nil {
		return nil, err
	}
	return group, nil
}

func (r *mysqlBoardRepository) DeleteGroup(ctx context.Context, id int) error {
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("group_id = ?", id).Delete(&entities.Item{}).Error; err != nil {
			return err
		}
		return tx.Delete(&entities.Group{}, id).Error
	})
}

// ----- Column -----

func (r *mysqlBoardRepository) CreateColumn(ctx context.Context, column *entities.Column) (*entities.Column, error) {
	if err := r.db.WithContext(ctx).Create(column).Error; err != nil {
		return nil, err
	}
	return column, nil
}

func (r *mysqlBoardRepository) ListColumns(ctx context.Context, boardID int) ([]*entities.Column, error) {
	var list []*entities.Column
	err := r.db.WithContext(ctx).
		Where("board_id = ?", boardID).
		Order("position ASC, id ASC").
		Find(&list).Error
	return list, err
}

func (r *mysqlBoardRepository) GetColumn(ctx context.Context, id int) (*entities.Column, error) {
	var col entities.Column
	err := r.db.WithContext(ctx).First(&col, id).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, nil
		}
		return nil, err
	}
	return &col, nil
}

func (r *mysqlBoardRepository) UpdateColumn(ctx context.Context, column *entities.Column) (*entities.Column, error) {
	if err := r.db.WithContext(ctx).Save(column).Error; err != nil {
		return nil, err
	}
	return column, nil
}

func (r *mysqlBoardRepository) DeleteColumn(ctx context.Context, id int) error {
	return r.db.WithContext(ctx).Delete(&entities.Column{}, id).Error
}

// ----- BoardView -----

func (r *mysqlBoardRepository) CreateView(ctx context.Context, view *entities.BoardView) (*entities.BoardView, error) {
	if err := r.db.WithContext(ctx).Create(view).Error; err != nil {
		return nil, err
	}
	return view, nil
}

func (r *mysqlBoardRepository) ListViews(ctx context.Context, boardID int) ([]*entities.BoardView, error) {
	var list []*entities.BoardView
	err := r.db.WithContext(ctx).
		Where("board_id = ?", boardID).
		Order("position ASC, id ASC").
		Find(&list).Error
	return list, err
}

func (r *mysqlBoardRepository) GetView(ctx context.Context, id int) (*entities.BoardView, error) {
	var view entities.BoardView
	err := r.db.WithContext(ctx).First(&view, id).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, nil
		}
		return nil, err
	}
	return &view, nil
}

func (r *mysqlBoardRepository) GetViewByToken(ctx context.Context, token string) (*entities.BoardView, error) {
	var view entities.BoardView
	err := r.db.WithContext(ctx).Where("share_token = ?", token).First(&view).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, nil
		}
		return nil, err
	}
	return &view, nil
}

func (r *mysqlBoardRepository) UpdateView(ctx context.Context, view *entities.BoardView) (*entities.BoardView, error) {
	if err := r.db.WithContext(ctx).Save(view).Error; err != nil {
		return nil, err
	}
	return view, nil
}

func (r *mysqlBoardRepository) DeleteView(ctx context.Context, id int) error {
	return r.db.WithContext(ctx).Delete(&entities.BoardView{}, id).Error
}

// ----- StatusOption -----

func (r *mysqlBoardRepository) CreateStatusOption(ctx context.Context, opt *entities.StatusOption) (*entities.StatusOption, error) {
	if err := r.db.WithContext(ctx).Create(opt).Error; err != nil {
		return nil, err
	}
	return opt, nil
}

func (r *mysqlBoardRepository) ListStatusOptions(ctx context.Context, columnID int) ([]*entities.StatusOption, error) {
	var list []*entities.StatusOption
	err := r.db.WithContext(ctx).
		Where("column_id = ?", columnID).
		Order("position ASC, id ASC").
		Find(&list).Error
	return list, err
}

func (r *mysqlBoardRepository) GetStatusOption(ctx context.Context, id int) (*entities.StatusOption, error) {
	var opt entities.StatusOption
	err := r.db.WithContext(ctx).First(&opt, id).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, nil
		}
		return nil, err
	}
	return &opt, nil
}

func (r *mysqlBoardRepository) UpdateStatusOption(ctx context.Context, opt *entities.StatusOption) (*entities.StatusOption, error) {
	if err := r.db.WithContext(ctx).Save(opt).Error; err != nil {
		return nil, err
	}
	return opt, nil
}

func (r *mysqlBoardRepository) DeleteStatusOption(ctx context.Context, id int) error {
	return r.db.WithContext(ctx).Delete(&entities.StatusOption{}, id).Error
}

// ----- Item -----

func (r *mysqlBoardRepository) CreateItem(ctx context.Context, item *entities.Item) (*entities.Item, error) {
	if err := r.db.WithContext(ctx).Create(item).Error; err != nil {
		return nil, err
	}
	return item, nil
}

func (r *mysqlBoardRepository) GetItem(ctx context.Context, id int) (*entities.Item, error) {
	var item entities.Item
	err := r.db.WithContext(ctx).First(&item, id).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, nil
		}
		return nil, err
	}
	return &item, nil
}

func (r *mysqlBoardRepository) ListItems(ctx context.Context, boardID int) ([]*entities.Item, error) {
	var list []*entities.Item
	err := r.db.WithContext(ctx).
		Where("board_id = ? AND archived_at IS NULL", boardID).
		Order("position ASC, id ASC").
		Find(&list).Error
	return list, err
}

func (r *mysqlBoardRepository) UpdateItem(ctx context.Context, item *entities.Item) (*entities.Item, error) {
	if err := r.db.WithContext(ctx).Save(item).Error; err != nil {
		return nil, err
	}
	return item, nil
}

func (r *mysqlBoardRepository) DeleteItem(ctx context.Context, id int) error {
	return r.db.WithContext(ctx).Delete(&entities.Item{}, id).Error
}

func (r *mysqlBoardRepository) CountItemsInGroup(ctx context.Context, groupID int) (int64, error) {
	var count int64
	err := r.db.WithContext(ctx).
		Model(&entities.Item{}).
		Where("group_id = ?", groupID).
		Count(&count).Error
	return count, err
}
