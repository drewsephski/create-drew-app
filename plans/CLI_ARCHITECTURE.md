# Enhanced CLI Architecture Specification

## Overview

This document outlines the architecture for transforming the existing `create-modern-app` CLI into a robust `create-t3-app` alternative with modular, composable features.

---

## 1. Template System Architecture

### 1.1 Feature-Based Template Model

The CLI adopts a **composable feature model** rather than hardcoded templates. The base is always Next.js 15 + TypeScript 5.8 + Tailwind CSS v4, with optional features layered on top.

```typescript
// Core abstraction: Feature Definition
interface Feature {
  id: FeatureId;
  name: string;
  description: string;
  category: 'database' | 'api' | 'auth' | 'ui' | 'tooling';
  
  // Dependencies on other features
  requires?: FeatureId[];
  
  // Conflicts with other features
  conflicts?: FeatureId[];
  
  // NPM dependencies to add
  dependencies?: Dependency[];
  devDependencies?: Dependency[];
  
  // Files this feature contributes
  files: FileGenerator[];
  
  // Post-installation hooks
  postInstall?: PostInstallHook[];
}

type FeatureId = 
  | 'trpc' 
  | 'prisma' 
  | 'authjs' 
  | 'shadcn' 
  | 'next-auth-prisma-adapter';

interface Dependency {
  name: string;
  version: string;
  condition?: (ctx: ProjectContext) => boolean;
}

interface FileGenerator {
  path: string;
  template: TemplateSource;
  condition?: (ctx: ProjectContext) => boolean;
  // Allow multiple features to contribute to same file
  mergeStrategy?: 'overwrite' | 'append' | 'prepend' | 'merge-imports';
}

type TemplateSource = 
  | string                                    // Static string
  | ((ctx: ProjectContext) => string)         // Dynamic generator
  | { type: 'ejs'; path: string }             // External EJS template
  | { type: 'file'; source: string };         // Copy from templates dir

interface ProjectContext {
  projectName: string;
  projectPath: string;
  features: FeatureId[];
  packageManager: 'npm' | 'pnpm' | 'yarn' | 'bun';
  databaseProvider?: 'postgresql' | 'mysql' | 'sqlite' | 'mongodb';
}
```

### 1.2 Feature Registry

Features are registered in a central registry with their relationships:

```typescript
// src/features/registry.ts
export const featureRegistry: Record<FeatureId, Feature> = {
  trpc: {
    id: 'trpc',
    name: 'tRPC',
    description: 'End-to-end typesafe APIs',
    category: 'api',
    dependencies: [
      { name: '@trpc/server', version: '^11.0.0' },
      { name: '@trpc/client', version: '^11.0.0' },
      { name: '@trpc/react-query', version: '^11.0.0' },
      { name: '@tanstack/react-query', version: '^5.0.0' },
      { name: 'superjson', version: '^2.0.0' },
    ],
    files: [
      { path: 'src/trpc/client.tsx', template: trpcClientTemplate },
      { path: 'src/trpc/server.ts', template: trpcServerTemplate },
      { path: 'src/app/api/trpc/[trpc]/route.ts', template: trpcApiRouteTemplate },
      { path: 'src/server/routers/_app.ts', template: trpcRootRouterTemplate },
      { path: 'src/server/trpc.ts', template: trpcContextTemplate },
    ],
  },
  
  prisma: {
    id: 'prisma',
    name: 'Prisma ORM',
    description: 'Type-safe database ORM',
    category: 'database',
    dependencies: [
      { name: '@prisma/client', version: '^6.19.0' },
    ],
    devDependencies: [
      { name: 'prisma', version: '^6.19.0' },
    ],
    files: [
      { path: 'prisma/schema.prisma', template: prismaSchemaTemplate, mergeStrategy: 'overwrite' },
      { path: 'src/lib/db.ts', template: prismaClientTemplate },
      { path: '.env.example', template: envExampleTemplate, mergeStrategy: 'append' },
    ],
    postInstall: [
      { command: 'npx prisma init', condition: ctx => !existsSync(join(ctx.projectPath, 'prisma')) },
    ],
  },
  
  authjs: {
    id: 'authjs',
    name: 'Auth.js v5',
    description: 'Authentication for the Web',
    category: 'auth',
    // Auth.js requires a database for session persistence
    requires: ['prisma'],  // Can be made optional with JWT strategy
    dependencies: [
      { name: 'next-auth', version: '^5.0.0-beta.25' },
      { name: '@auth/prisma-adapter', version: '^2.0.0', condition: ctx => ctx.features.includes('prisma') },
    ],
    files: [
      { path: 'src/auth.ts', template: authConfigTemplate },
      { path: 'src/app/api/auth/[...nextauth]/route.ts', template: authApiRouteTemplate },
      { path: 'src/middleware.ts', template: authMiddlewareTemplate, condition: ctx => ctx.features.includes('middleware') },
      { path: 'prisma/schema.prisma', template: authPrismaSchemaTemplate, mergeStrategy: 'merge-imports', condition: ctx => ctx.features.includes('prisma') },
      { path: 'src/app/login/page.tsx', template: authLoginPageTemplate },
    ],
  },
  
  shadcn: {
    id: 'shadcn',
    name: 'shadcn/ui',
    description: 'Beautiful UI components',
    category: 'ui',
    dependencies: [
      { name: 'class-variance-authority', version: '^0.7.0' },
      { name: 'clsx', version: '^2.0.0' },
      { name: 'tailwind-merge', version: '^2.0.0' },
    ],
    files: [
      { path: 'components.json', template: shadcnConfigTemplate },
      { path: 'src/lib/utils.ts', template: cnUtilTemplate, mergeStrategy: 'overwrite' },
      { path: 'src/app/globals.css', template: shadcnGlobalsCssTemplate, mergeStrategy: 'overwrite' },
    ],
    postInstall: [
      { command: 'npx shadcn@latest init -y -d', type: 'shadcn-init' },
    ],
  },
};
```

### 1.3 Feature Validation

```typescript
// src/features/validator.ts
export class FeatureValidator {
  validate(features: FeatureId[]): ValidationResult {
    const errors: string[] = [];
    const warnings: string[] = [];
    
    for (const featureId of features) {
      const feature = featureRegistry[featureId];
      
      // Check required features
      if (feature.requires) {
        for (const req of feature.requires) {
          if (!features.includes(req)) {
            errors.push(`${feature.name} requires ${featureRegistry[req].name}`);
          }
        }
      }
      
      // Check conflicts
      if (feature.conflicts) {
        for (const conflict of feature.conflicts) {
          if (features.includes(conflict)) {
            errors.push(`${feature.name} conflicts with ${featureRegistry[conflict].name}`);
          }
        }
      }
    }
    
    return { valid: errors.length === 0, errors, warnings };
  }
  
  // Auto-resolve missing dependencies
  resolveDependencies(features: FeatureId[]): FeatureId[] {
    const resolved = new Set(features);
    let changed = true;
    
    while (changed) {
      changed = false;
      for (const featureId of resolved) {
        const feature = featureRegistry[featureId];
        if (feature.requires) {
          for (const req of feature.requires) {
            if (!resolved.has(req)) {
              resolved.add(req);
              changed = true;
            }
          }
        }
      }
    }
    
    return Array.from(resolved);
  }
}
```

---

## 2. File Generation Strategy

### 2.1 Template Engine

Use a multi-strategy template system supporting inline, EJS, and external files:

```typescript
// src/templates/engine.ts
export class TemplateEngine {
  private templateDir: string;
  
  constructor(templateDir: string) {
    this.templateDir = templateDir;
  }
  
  async render(source: TemplateSource, ctx: ProjectContext): Promise<string> {
    if (typeof source === 'string') {
      return source;
    }
    
    if (typeof source === 'function') {
      return source(ctx);
    }
    
    if (source.type === 'ejs') {
      const templatePath = join(this.templateDir, source.path);
      const template = await readFile(templatePath, 'utf-8');
      return ejs.render(template, ctx);
    }
    
    if (source.type === 'file') {
      const sourcePath = join(this.templateDir, source.source);
      return readFile(sourcePath, 'utf-8');
    }
    
    throw new Error(`Unknown template source type`);
  }
}
```

### 2.2 File Merger for Interdependent Features

Handle cases where multiple features contribute to the same file (e.g., schema.prisma):

```typescript
// src/generation/file-merger.ts
export class FileMerger {
  merge(contentA: string, contentB: string, strategy: MergeStrategy, ctx: ProjectContext): string {
    switch (strategy) {
      case 'overwrite':
        return contentB;
        
      case 'append':
        return contentA + '\n' + contentB;
        
      case 'prepend':
        return contentB + '\n' + contentA;
        
      case 'merge-imports':
        return this.mergeImports(contentA, contentB);
        
      default:
        return contentB;
    }
  }
  
  private mergeImports(base: string, extension: string): string {
    // Parse both files for imports/models
    const baseImports = this.extractImports(base);
    const extensionImports = this.extractImports(extension);
    
    // Merge unique imports
    const allImports = new Set([...baseImports, ...extensionImports]);
    
    // Merge models
    const baseModels = this.extractModels(base);
    const extensionModels = this.extractModels(extension);
    
    // Reconstruct file
    return this.reconstructPrismaSchema(
      Array.from(allImports),
      { ...baseModels, ...extensionModels }
    );
  }
}
```

### 2.3 Dynamic Content Generator

```typescript
// src/generation/content-generator.ts
export class ContentGenerator {
  private templateEngine: TemplateEngine;
  
  async generateFile(
    fileDef: FileGenerator,
    ctx: ProjectContext,
    existingContent?: string
  ): Promise<string> {
    // Check if this file should be generated
    if (fileDef.condition && !fileDef.condition(ctx)) {
      return existingContent || '';
    }
    
    const newContent = await this.templateEngine.render(fileDef.template, ctx);
    
    if (existingContent && fileDef.mergeStrategy && fileDef.mergeStrategy !== 'overwrite') {
      const merger = new FileMerger();
      return merger.merge(existingContent, newContent, fileDef.mergeStrategy, ctx);
    }
    
    return newContent;
  }
  
  // Generate package.json with merged dependencies
  generatePackageJson(ctx: ProjectContext): PackageJson {
    const basePackage = this.getBasePackage(ctx);
    
    for (const featureId of ctx.features) {
      const feature = featureRegistry[featureId];
      
      for (const dep of feature.dependencies || []) {
        if (!dep.condition || dep.condition(ctx)) {
          basePackage.dependencies[dep.name] = dep.version;
        }
      }
      
      for (const dep of feature.devDependencies || []) {
        if (!dep.condition || dep.condition(ctx)) {
          basePackage.devDependencies[dep.name] = dep.version;
        }
      }
    }
    
    return basePackage;
  }
}
```

### 2.4 Template File Organization

```
templates/
├── base/                           # Always included
│   ├── package.json.ejs
│   ├── tsconfig.json
│   ├── next.config.js
│   ├── src/
│   │   ├── app/
│   │   │   ├── layout.tsx.ejs
│   │   │   ├── page.tsx.ejs
│   │   │   └── globals.css
│   │   └── lib/
│   │       └── utils.ts
│   └── .gitignore
│
├── features/                       # Feature-specific templates
│   ├── trpc/
│   │   ├── client.tsx.ejs
│   │   ├── server.ts.ejs
│   │   ├── api-route.ts.ejs
│   │   └── routers/
│   │       └── _app.ts.ejs
│   │
│   ├── prisma/
│   │   ├── schema.prisma.ejs
│   │   └── db.ts.ejs
│   │
│   ├── authjs/
│   │   ├── auth.ts.ejs
│   │   ├── api-route.ts.ejs
│   │   ├── middleware.ts.ejs
│   │   ├── login-page.tsx.ejs
│   │   └── prisma-schema-addition.prisma
│   │
│   └── shadcn/
│       ├── components.json.ejs
│       └── globals.css.override
│
└── partials/                       # Reusable template fragments
    ├── imports/
    │   ├── trpc-client.ts
    │   └── trpc-server.ts
    └── models/
        └── user.prisma
```

---

## 3. CLI Flow Architecture

### 3.1 Prompt Sequence

```typescript
// src/prompts/flow.ts
export class CLIFlow {
  async run(): Promise<ProjectContext> {
    // Step 1: Project Name
    const projectName = await this.promptProjectName();
    
    // Step 2: Package Manager Selection
    const packageManager = await this.promptPackageManager();
    
    // Step 3: Feature Selection (multi-select)
    const features = await this.promptFeatures();
    
    // Step 4: Conditional Prompts based on features
    const conditionalData = await this.promptConditional(features);
    
    // Step 5: Validate & Confirm
    const validatedFeatures = this.validator.resolveDependencies(features);
    const confirmation = await this.confirmSelection({
      projectName,
      packageManager,
      features: validatedFeatures,
      ...conditionalData,
    });
    
    if (!confirmation) {
      throw new CancelError('User cancelled');
    }
    
    return {
      projectName,
      projectPath: join(process.cwd(), projectName),
      packageManager,
      features: validatedFeatures,
      ...conditionalData,
    };
  }
  
  private async promptFeatures(): Promise<FeatureId[]> {
    const featureGroups = this.groupFeaturesByCategory();
    
    const selected: FeatureId[] = [];
    
    for (const [category, features] of Object.entries(featureGroups)) {
      const categorySelection = await multiselect({
        message: `Select ${category} features:`,
        options: features.map(f => ({
          value: f.id,
          label: f.name,
          hint: f.description,
        })),
      });
      
      if (isCancelled(categorySelection)) {
        throw new CancelError('User cancelled');
      }
      
      selected.push(...categorySelection);
    }
    
    return selected;
  }
  
  private async promptConditional(features: FeatureId[]): Promise<Partial<ProjectContext>> {
    const conditional: Partial<ProjectContext> = {};
    
    // If Prisma selected, ask for database provider
    if (features.includes('prisma')) {
      conditional.databaseProvider = await select({
        message: 'Choose your database provider:',
        options: [
          { value: 'postgresql', label: 'PostgreSQL', hint: 'Recommended for production' },
          { value: 'mysql', label: 'MySQL' },
          { value: 'sqlite', label: 'SQLite', hint: 'Good for development' },
          { value: 'mongodb', label: 'MongoDB' },
        ],
      });
    }
    
    return conditional;
  }
}
```

### 3.2 Installation Orchestration

```typescript
// src/installation/orchestrator.ts
export class InstallationOrchestrator {
  async execute(ctx: ProjectContext): Promise<void> {
    const s = spinner();
    
    // Phase 1: Create directory structure
    s.start('Creating project structure...');
    await this.createDirectoryStructure(ctx);
    s.stop('Project structure created');
    
    // Phase 2: Generate base files
    s.start('Generating base files...');
    await this.generateBaseFiles(ctx);
    s.stop('Base files generated');
    
    // Phase 3: Generate feature files
    s.start('Generating feature files...');
    await this.generateFeatureFiles(ctx);
    s.stop('Feature files generated');
    
    // Phase 4: Install dependencies
    s.start(`Installing dependencies with ${ctx.packageManager}...`);
    await this.installDependencies(ctx);
    s.stop('Dependencies installed');
    
    // Phase 5: Run post-install hooks
    s.start('Running post-installation setup...');
    await this.runPostInstallHooks(ctx);
    s.stop('Setup complete');
  }
  
  private async generateFeatureFiles(ctx: ProjectContext): Promise<void> {
    const generator = new ContentGenerator();
    const fileMap = new Map<string, string>();
    
    // Collect all files from all features
    for (const featureId of ctx.features) {
      const feature = featureRegistry[featureId];
      
      for (const fileDef of feature.files) {
        const existing = fileMap.get(fileDef.path);
        const content = await generator.generateFile(fileDef, ctx, existing);
        fileMap.set(fileDef.path, content);
      }
    }
    
    // Write all files
    for (const [filePath, content] of fileMap) {
      const fullPath = join(ctx.projectPath, filePath);
      await mkdir(dirname(fullPath), { recursive: true });
      await writeFile(fullPath, content);
    }
  }
  
  private async runPostInstallHooks(ctx: ProjectContext): Promise<void> {
    for (const featureId of ctx.features) {
      const feature = featureRegistry[featureId];
      
      if (feature.postInstall) {
        for (const hook of feature.postInstall) {
          if (hook.condition && !hook.condition(ctx)) {
            continue;
          }
          
          await execa(hook.command, [], {
            cwd: ctx.projectPath,
            stdio: 'inherit',
          });
        }
      }
    }
  }
}
```

---

## 4. Code Organization

### 4.1 Project Structure

```
src/
├── index.ts                    # CLI entry point
├── cli.ts                      # Main CLI orchestrator
│
├── prompts/
│   ├── index.ts                # Export all prompts
│   ├── flow.ts                 # Main prompt flow orchestrator
│   ├── project-name.ts         # Project name prompt
│   ├── package-manager.ts      # Package manager selection
│   ├── features.ts             # Feature selection prompts
│   └── confirmations.ts        # Validation confirmations
│
├── features/
│   ├── index.ts                # Feature exports
│   ├── registry.ts             # Feature definitions
│   ├── validator.ts            # Feature validation logic
│   └── types.ts                # Feature type definitions
│
├── templates/
│   ├── engine.ts               # Template rendering engine
│   ├── loader.ts               # Template file loader
│   └── helpers.ts              # Template helper functions
│
├── generation/
│   ├── generator.ts            # Main file generator
│   ├── file-merger.ts          # File merging strategies
│   ├── package-builder.ts      # package.json builder
│   └── types.ts                # Generation types
│
├── installation/
│   ├── orchestrator.ts         # Installation orchestrator
│   ├── package-managers.ts     # Package manager abstractions
│   └── hooks.ts                # Post-install hooks
│
├── utils/
│   ├── fs.ts                   # File system utilities
│   ├── spinner.ts              # Spinner/loading utilities
│   ├── validation.ts           # Input validation
│   └── logger.ts               # Logging utilities
│
└── constants.ts                # CLI constants

templates/
├── base/                       # Base template files
├── features/                   # Feature-specific templates
└── partials/                   # Reusable template fragments
```

### 4.2 Key Interfaces Summary

```typescript
// src/types/index.ts

export interface CLIConfig {
  name: string;
  version: string;
  templatesDir: string;
  defaultFeatures: FeatureId[];
}

export interface ProjectContext {
  projectName: string;
  projectPath: string;
  packageManager: PackageManager;
  features: FeatureId[];
  databaseProvider?: DatabaseProvider;
}

export type PackageManager = 'npm' | 'pnpm' | 'yarn' | 'bun';
export type DatabaseProvider = 'postgresql' | 'mysql' | 'sqlite' | 'mongodb';

export interface Feature {
  id: FeatureId;
  name: string;
  description: string;
  category: FeatureCategory;
  requires?: FeatureId[];
  conflicts?: FeatureId[];
  dependencies?: Dependency[];
  devDependencies?: Dependency[];
  files: FileGenerator[];
  postInstall?: PostInstallHook[];
}

export interface FileGenerator {
  path: string;
  template: TemplateSource;
  condition?: ConditionFn;
  mergeStrategy?: MergeStrategy;
}

export type TemplateSource = 
  | string 
  | ((ctx: ProjectContext) => string)
  | { type: 'ejs'; path: string }
  | { type: 'file'; source: string };

export type MergeStrategy = 'overwrite' | 'append' | 'prepend' | 'merge-imports';
export type ConditionFn = (ctx: ProjectContext) => boolean;

export interface PostInstallHook {
  command: string;
  condition?: ConditionFn;
  type?: 'command' | 'shadcn-init';
}
```

---

## 5. User Journey Flow Diagram

```mermaid
flowchart TD
    Start([Start CLI]) --> Intro[Display Intro Banner]
    Intro --> ProjectName[Prompt: Project Name]
    ProjectName --> ValidateName{Valid?}
    ValidateName -->|No| ProjectName
    ValidateName -->|Yes| PackageManager[Prompt: Package Manager]
    
    PackageManager --> Features[Prompt: Select Features]
    Features --> DisplayFeatures[Show Feature Categories]
    DisplayFeatures --> SelectFeatures[User Selects Features]
    
    SelectFeatures --> Conditional1{Prisma Selected?}
    Conditional1 -->|Yes| DatabaseProvider[Prompt: Database Provider]
    Conditional1 -->|No| Conditional2
    DatabaseProvider --> Conditional2{Auth.js Selected?}
    
    Conditional2 -->|Yes| AuthConfig[Configure Auth Providers]
    Conditional2 -->|No| Validate
    AuthConfig --> Validate
    
    Validate --> AutoResolve[Auto-resolve Dependencies]
    AutoResolve --> ShowSummary[Display Configuration Summary]
    ShowSummary --> Confirm{User Confirms?}
    
    Confirm -->|No| Cancelled([Cancelled])
    Confirm -->|Yes| CreateDir[Create Project Directory]
    
    CreateDir --> GenBase[Generate Base Files]
    GenBase --> GenFeatures[Generate Feature Files]
    GenFeatures --> MergeFiles[Merge Interdependent Files]
    MergeFiles --> InstallDeps[Install Dependencies]
    InstallDeps --> PostInstall[Run Post-Install Hooks]
    
    PostInstall --> Success[Display Success Message]
    Success --> NextSteps[Show Next Steps]
    NextSteps --> End([End])
    
    Cancelled --> End
```

---

## 6. Feature Interdependency Diagram

```mermaid
flowchart LR
    subgraph Base["Base Stack Always Included"]
        Next[Next.js 15.1.8+]
        TS[TypeScript 5.8+]
        Tailwind[Tailwind CSS v4]
        ESLint[ESLint + Prettier]
    end
    
    subgraph Optional["Optional Features"]
        TRPC[tRPC]
        Prisma[Prisma ORM]
        Auth[Auth.js v5]
        Shadcn[shadcn/ui]
    end
    
    subgraph Dependencies["Feature Dependencies"]
        Auth -.->|requires| Prisma
        Auth -.->|extends| Prisma
    end
    
    Next --> TRPC
    Next --> Auth
    TS --> Prisma
    Tailwind --> Shadcn
    
    style Base fill:#e1f5fe
    style Optional fill:#f3e5f5
    style Dependencies fill:#fff3e0
```

---

## 7. Implementation Considerations

### 7.1 Key Design Decisions

1. **Composable Features**: Instead of fixed templates, features are composable modules that can be mixed and matched.

2. **External Templates**: Use EJS templates in external files for maintainability, with inline functions for simple dynamic content.

3. **File Merging**: Support merging strategies for files that multiple features contribute to (e.g., schema.prisma).

4. **Dependency Resolution**: Automatic resolution of feature dependencies prevents invalid configurations.

5. **Package Manager Support**: Abstract package manager operations to support npm, pnpm, yarn, and bun.

### 7.2 Error Handling Strategy

```typescript
// src/errors/index.ts
export class CLIError extends Error {
  constructor(message: string, public code: string) {
    super(message);
    this.name = 'CLIError';
  }
}

export class ValidationError extends CLIError {
  constructor(message: string) {
    super(message, 'VALIDATION_ERROR');
  }
}

export class FeatureConflictError extends CLIError {
  constructor(public features: FeatureId[]) {
    super(`Features ${features.join(', ')} conflict with each other`, 'FEATURE_CONFLICT');
  }
}

export class CancelError extends CLIError {
  constructor(message = 'User cancelled') {
    super(message, 'CANCELLED');
  }
}
```

### 7.3 Testing Strategy

1. **Unit Tests**: Test individual features, validators, and generators in isolation
2. **Integration Tests**: Test full CLI flows with different feature combinations
3. **Snapshot Tests**: Validate generated file content matches expected output
4. **E2E Tests**: Run actual CLI in temp directories and verify created projects build successfully

---

## 8. Summary

This architecture transforms the monolithic CLI into a modular, maintainable system:

- **Template System**: Composable features with dependency resolution
- **File Generation**: Multi-strategy template engine with merge capabilities
- **CLI Flow**: Structured prompt flow with conditional branching
- **Code Organization**: Clear separation of concerns across modules

The design supports future extensibility for additional features while maintaining type safety and validation throughout the CLI experience.
