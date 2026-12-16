package entities

// Resultados da busca global (MVP: por título, no MySQL; Meilisearch é P1).

type SearchItemHit struct {
	ID        int    `json:"id"`
	Name      string `json:"name"`
	BoardID   int    `json:"board_id"`
	BoardName string `json:"board_name"`
	GroupID   int    `json:"group_id"`
	ParentID  int    `json:"parent_id"`
}

type SearchBoardHit struct {
	ID          int    `json:"id"`
	Name        string `json:"name"`
	WorkspaceID int    `json:"workspace_id"`
}

type SearchDocHit struct {
	ID          int    `json:"id"`
	Title       string `json:"title"`
	WorkspaceID int    `json:"workspace_id"`
}

type SearchResponse struct {
	Items  []*SearchItemHit  `json:"items"`
	Boards []*SearchBoardHit `json:"boards"`
	Docs   []*SearchDocHit   `json:"docs"`
}
