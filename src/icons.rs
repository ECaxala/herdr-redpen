//! Which icon a file or folder gets in the tree: a name in the mod's
//! `filetypes/` folder (Material Icon Theme, MIT), by file name first, then
//! by extension; `document` when nothing matches.

pub fn for_folder(name: &str) -> &'static str {
    match name.to_ascii_lowercase().as_str() {
        "src" | "source" | "sources" => "folder-src",
        "test" | "tests" | "__tests__" | "spec" | "specs" | "e2e" => "folder-test",
        "doc" | "docs" | "documentation" => "folder-docs",
        "node_modules" => "folder-node",
        ".git" => "folder-git",
        ".github" => "folder-github",
        "img" | "image" | "images" | "icons" | "assets" | "media" => "folder-images",
        "public" | "static" | "www" => "folder-public",
        "script" | "scripts" | "bin" => "folder-scripts",
        "lib" | "libs" | "vendor" | "packages" | "crates" => "folder-lib",
        "components" | "widgets" | "ui" => "folder-components",
        "dist" | "build" | "out" | "target" | "release" => "folder-dist",
        "config" | "configs" | "conf" | "settings" | ".config" => "folder-config",
        ".vscode" => "folder-vscode",
        "include" | "includes" => "folder-include",
        "app" | "apps" => "folder-app",
        "api" | "apis" => "folder-api",
        "res" | "resources" => "folder-resource",
        "util" | "utils" | "helpers" => "folder-utils",
        _ => "folder-base",
    }
}

pub fn for_file(name: &str) -> &'static str {
    let lower = name.to_ascii_lowercase();
    if let Some(icon) = by_name(&lower) {
        return icon;
    }
    if lower.contains(".test.") || lower.contains(".spec.") {
        if lower.ends_with(".ts") || lower.ends_with(".tsx") {
            return "test-ts";
        }
        if lower.ends_with(".js") || lower.ends_with(".mjs") {
            return "test-js";
        }
        if lower.ends_with(".jsx") {
            return "test-jsx";
        }
    }
    let ext = lower.rsplit_once('.').map_or("", |(_, e)| e);
    by_extension(ext)
}

fn by_name(lower: &str) -> Option<&'static str> {
    if lower.starts_with("readme") {
        return Some("readme");
    }
    if lower.starts_with("license") || lower.starts_with("licence") || lower == "copying" {
        return Some("license");
    }
    if lower.starts_with("changelog") || lower == "changes.md" {
        return Some("changelog");
    }
    if lower.starts_with("dockerfile")
        || lower.starts_with("docker-compose")
        || lower.starts_with("compose.y")
    {
        return Some("docker");
    }
    if lower.starts_with(".env") {
        return Some("tune");
    }
    if lower.starts_with("tsconfig") || lower.starts_with("jsconfig") {
        return Some("tsconfig");
    }
    if lower.starts_with(".eslintrc") || lower.starts_with("eslint.config") {
        return Some("eslint");
    }
    if lower.starts_with(".prettierrc") || lower.starts_with("prettier.config") {
        return Some("prettier");
    }
    if lower.starts_with("vite.config") {
        return Some("vite");
    }
    if lower.starts_with("vitest.config") {
        return Some("vitest");
    }
    if lower.starts_with("jest.config") {
        return Some("jest");
    }
    if lower.starts_with("tailwind.config") {
        return Some("tailwindcss");
    }
    if lower.starts_with("webpack.config") {
        return Some("webpack");
    }
    if lower.starts_with("rollup.config") {
        return Some("rollup");
    }
    if lower.starts_with("next.config") {
        return Some("next");
    }
    if lower.starts_with("nuxt.config") {
        return Some("nuxt");
    }
    if lower.starts_with("babel.config") || lower == ".babelrc" {
        return Some("babel");
    }
    Some(match lower {
        "package.json" | "package-lock.json" | ".npmrc" => "npm",
        "yarn.lock" | ".yarnrc" | ".yarnrc.yml" => "yarn",
        "pnpm-lock.yaml" | "pnpm-workspace.yaml" => "pnpm",
        "bun.lock" | "bun.lockb" | "bunfig.toml" => "bun",
        "deno.json" | "deno.jsonc" | "deno.lock" => "deno",
        "cargo.toml" | "cargo.lock" => "rust",
        "go.mod" | "go.sum" | "go.work" => "go-mod",
        "makefile" | "gnumakefile" | "justfile" => "makefile",
        "cmakelists.txt" => "cmake",
        "build.gradle" | "settings.gradle" | "build.gradle.kts" | "settings.gradle.kts" => "gradle",
        ".gitignore" | ".gitattributes" | ".gitmodules" | ".gitkeep" => "git",
        ".editorconfig" => "editorconfig",
        "angular.json" => "angular",
        "biome.json" | "biome.jsonc" => "biome",
        "turbo.json" => "turborepo",
        ".swcrc" => "swc",
        ".gitlab-ci.yml" => "gitlab",
        "flake.nix" | "flake.lock" | "default.nix" | "shell.nix" => "nix",
        "gemfile" | "gemfile.lock" | "rakefile" => "ruby",
        "favicon.ico" => "favicon",
        _ => return None,
    })
}

fn by_extension(ext: &str) -> &'static str {
    match ext {
        "ts" | "mts" | "cts" => "typescript",
        "tsx" => "react_ts",
        "js" | "mjs" | "cjs" => "javascript",
        "jsx" => "react",
        "json" | "jsonc" | "json5" | "jsonl" => "json",
        "md" | "markdown" | "mdx" | "mdc" => "markdown",
        "rs" => "rust",
        "py" | "pyi" | "pyw" => "python",
        "go" => "go",
        "java" | "jar" => "java",
        "kt" | "kts" => "kotlin",
        "swift" => "swift",
        "c" => "c",
        "h" => "h",
        "cc" | "cpp" | "cxx" | "c++" => "cpp",
        "hh" | "hpp" | "hxx" => "hpp",
        "cs" | "csx" => "csharp",
        "html" | "htm" | "xhtml" => "html",
        "css" => "css",
        "scss" | "sass" => "sass",
        "less" => "less",
        "yml" | "yaml" => "yaml",
        "toml" => "toml",
        "xml" | "xsd" | "xsl" | "plist" => "xml",
        "svg" => "svg",
        "png" | "jpg" | "jpeg" | "gif" | "webp" | "bmp" | "tif" | "tiff" | "avif" | "heic" => {
            "image"
        }
        "ico" => "favicon",
        "pdf" => "pdf",
        "zip" | "tar" | "gz" | "tgz" | "bz2" | "xz" | "7z" | "rar" | "zst" => "zip",
        "lock" => "lock",
        "ini" | "cfg" | "conf" | "properties" => "settings",
        "sh" | "bash" | "zsh" | "fish" | "ksh" => "console",
        "ps1" | "psm1" | "psd1" => "powershell",
        "sql" | "sqlite" | "db" | "prisma" => "database",
        "graphql" | "gql" => "graphql",
        "vue" => "vue",
        "svelte" => "svelte",
        "astro" => "astro",
        "php" => "php",
        "rb" | "erb" | "gemspec" => "ruby",
        "lua" => "lua",
        "dart" => "dart",
        "ex" | "exs" | "heex" => "elixir",
        "erl" | "hrl" => "erlang",
        "hs" | "lhs" => "haskell",
        "scala" | "sc" | "sbt" => "scala",
        "clj" | "cljs" | "cljc" | "edn" => "clojure",
        "r" | "rmd" => "r",
        "jl" => "julia",
        "nix" => "nix",
        "tf" | "tfvars" | "hcl" => "terraform",
        "mk" => "makefile",
        "cmake" => "cmake",
        "gradle" => "gradle",
        "txt" | "text" | "rst" | "adoc" | "org" => "document",
        "log" => "log",
        "csv" | "tsv" => "table",
        "proto" => "proto",
        "zig" => "zig",
        "ml" | "mli" => "ocaml",
        "pl" | "pm" => "perl",
        "mp4" | "mov" | "webm" | "mkv" | "avi" => "video",
        "mp3" | "wav" | "flac" | "ogg" | "m4a" => "audio",
        "ttf" | "otf" | "woff" | "woff2" => "font",
        "pem" | "key" | "pub" => "key",
        "crt" | "cer" | "p12" => "certificate",
        "http" | "rest" => "http",
        "ipynb" => "jupyter",
        "diff" | "patch" => "diff",
        "mmd" | "mermaid" => "mermaid",
        "doc" | "docx" => "word",
        "ppt" | "pptx" => "powerpoint",
        "env" => "tune",
        _ => "document",
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names_win_over_extensions() {
        assert_eq!(for_file("README.md"), "readme");
        assert_eq!(for_file("package.json"), "npm");
        assert_eq!(for_file("auth.test.ts"), "test-ts");
        assert_eq!(for_file("main.rs"), "rust");
        assert_eq!(for_file("weird.xyz"), "document");
        assert_eq!(for_folder("SRC"), "folder-src");
    }

    #[test]
    fn every_icon_named_exists_in_the_mod() {
        let dir = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("mods/redpen/filetypes");
        let src = include_str!("icons.rs");
        for name in src.split('"').skip(1).step_by(2).filter(|s| {
            s.starts_with(|c: char| c.is_ascii_lowercase()) && !s.contains(['.', ' ', '*'])
        }) {
            if src.contains(&format!("=> \"{name}\""))
                || src.contains(&format!("Some(\"{name}\")"))
                || src.contains(&format!("return \"{name}\""))
            {
                assert!(
                    dir.join(format!("{name}.svg")).exists(),
                    "filetypes/{name}.svg is missing"
                );
            }
        }
    }
}
