package interfaces

import (
	"context"

	"friday/internal/entities"
)

// BoardRepositoryInterface gerencia o agregado de board (board, grupos, colunas, itens).
type BoardRepositoryInterface interface {
	// Board
	CreateBoard(ctx context.Context, board *entities.Board) (*entities.Board, error)
	GetBoard(ctx context.Context, id int) (*entities.Board, error)
	UpdateBoard(ctx context.Context, board *entities.Board) (*entities.Board, error)
	ListBoardsByWorkspace(ctx context.Context, workspaceID int) ([]*entities.Board, error)
	ListArchivedBoardsByAccount(ctx context.Context, accountID int) ([]*entities.Board, error)
	ListArchivedItems(ctx context.Context, boardID int) ([]*entities.Item, error)
	DeleteBoard(ctx context.Context, id int) error

	// Group
	CreateGroup(ctx context.Context, group *entities.Group) (*entities.Group, error)
	GetGroup(ctx context.Context, id int) (*entities.Group, error)
	ListGroups(ctx context.Context, boardID int) ([]*entities.Group, error)
	UpdateGroup(ctx context.Context, group *entities.Group) (*entities.Group, error)
	DeleteGroup(ctx context.Context, id int) error

	// Column
	CreateColumn(ctx context.Context, column *entities.Column) (*entities.Column, error)
	ListColumns(ctx context.Context, boardID int) ([]*entities.Column, error)
	UpdateColumn(ctx context.Context, column *entities.Column) (*entities.Column, error)
	DeleteColumn(ctx context.Context, id int) error
	GetColumn(ctx context.Context, id int) (*entities.Column, error)

	// BoardView
	CreateView(ctx context.Context, view *entities.BoardView) (*entities.BoardView, error)
	ListViews(ctx context.Context, boardID int) ([]*entities.BoardView, error)
	GetView(ctx context.Context, id int) (*entities.BoardView, error)
	GetViewByToken(ctx context.Context, token string) (*entities.BoardView, error)
	UpdateView(ctx context.Context, view *entities.BoardView) (*entities.BoardView, error)
	DeleteView(ctx context.Context, id int) error

	// StatusOption
	CreateStatusOption(ctx context.Context, opt *entities.StatusOption) (*entities.StatusOption, error)
	ListStatusOptions(ctx context.Context, columnID int) ([]*entities.StatusOption, error)
	GetStatusOption(ctx context.Context, id int) (*entities.StatusOption, error)
	UpdateStatusOption(ctx context.Context, opt *entities.StatusOption) (*entities.StatusOption, error)
	DeleteStatusOption(ctx context.Context, id int) error

	// Item
	CreateItem(ctx context.Context, item *entities.Item) (*entities.Item, error)
	GetItem(ctx context.Context, id int) (*entities.Item, error)
	ListItems(ctx context.Context, boardID int) ([]*entities.Item, error)
	UpdateItem(ctx context.Context, item *entities.Item) (*entities.Item, error)
	DeleteItem(ctx context.Context, id int) error

	// Contagem para posicionamento.
	CountItemsInGroup(ctx context.Context, groupID int) (int64, error)

	// Listagem por conta (usado pelo dashboard).
	ListBoardsByAccount(ctx context.Context, accountID int) ([]*entities.Board, error)
}
