package usecases

import "friday/internal/entities"

// Paleta de cores dos grupos (mesma ordem de monday-web/src/lib/groupColors.ts).
var groupColorPalette = []string{
	"#6161ff",
	"#00c875",
	"#e2445c",
	"#fdab3d",
	"#579bfc",
	"#ff642e",
	"#a25ddc",
	"#037f4c",
	"#9aadbd",
	"#66ccff",
}

// nextGroupColor escolhe a primeira cor da paleta ainda não usada pelos grupos
// existentes; com a paleta esgotada, cicla conforme a quantidade de grupos.
func nextGroupColor(existing []*entities.Group) string {
	used := make(map[string]bool, len(existing))
	for _, g := range existing {
		used[g.Color] = true
	}
	for _, c := range groupColorPalette {
		if !used[c] {
			return c
		}
	}
	return groupColorPalette[len(existing)%len(groupColorPalette)]
}
