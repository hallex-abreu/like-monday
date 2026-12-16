package entities

type StatusCount struct {
	Label string `json:"label"`
	Color string `json:"color"`
	Count int    `json:"count"`
}

type BoardCount struct {
	BoardID int    `json:"board_id"`
	Name    string `json:"name"`
	Items   int    `json:"items"`
}

type DashboardResponse struct {
	TotalWorkspaces int            `json:"total_workspaces"`
	TotalBoards     int            `json:"total_boards"`
	TotalItems      int            `json:"total_items"`
	TotalMembers    int            `json:"total_members"`
	StatusDist      []*StatusCount `json:"status_distribution"`
	PerBoard        []*BoardCount  `json:"per_board"`
}
