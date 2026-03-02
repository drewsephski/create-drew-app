#!/usr/bin/env node

import { text, select, confirm, multiselect, intro, outro, cancel, note, spinner, isCancel } from '@clack/prompts';
import { spawn } from 'child_process';
import { mkdirSync, existsSync, writeFileSync, readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// ============================================
// FEATURE REGISTRY
// ============================================

const featureRegistry = {
  trpc: {
    id: 'trpc',
    name: 'tRPC',
    description: 'End-to-end typesafe APIs with React Query',
    category: 'api',
    requires: [],
    dependencies: [
      { name: '@trpc/server', version: '^11.0.0' },
      { name: '@trpc/client', version: '^11.0.0' },
      { name: '@trpc/react-query', version: '^11.0.0' },
      { name: '@tanstack/react-query', version: '^5.0.0' },
      { name: 'superjson', version: '^2.0.0' },
      { name: 'zod', version: '^3.23.0' },
      { name: 'clsx', version: '^2.1.0' },
      { name: 'tailwind-merge', version: '^2.2.0' },
    ],
    devDependencies: [],
    files: [
      { path: 'lib/trpc/client.tsx', template: 'trpcClient' },
      { path: 'lib/trpc/server.ts', template: 'trpcServer' },
      { path: 'lib/trpc/query-client.ts', template: 'queryClient' },
      { path: 'app/api/trpc/[trpc]/route.ts', template: 'trpcApiRoute' },
      { path: 'server/trpc.ts', template: 'trpcContext' },
      { path: 'server/routers/_app.ts', template: 'trpcRootRouter' },
      { path: 'server/routers/post.ts', template: 'trpcPostRouter' },
    ],
  },
  
  prisma: {
    id: 'prisma',
    name: 'Prisma ORM',
    description: 'Type-safe database ORM with automatic migrations',
    category: 'database',
    requires: [],
    dependencies: [
      { name: '@prisma/client', version: '^6.19.0' },
    ],
    devDependencies: [
      { name: 'prisma', version: '^6.19.0' },
      { name: 'tsx', version: '^4.0.0' },
    ],
    files: [
      { path: 'prisma/schema.prisma', template: 'prismaSchema' },
      { path: 'lib/db.ts', template: 'prismaClient' },
      { path: '.env.example', template: 'envExample' },
    ],
    postInstall: ['prisma:generate'],
    scripts: {
      'prisma:generate': 'prisma generate',
      'prisma:migrate': 'prisma migrate dev',
      'prisma:studio': 'prisma studio',
      'prisma:seed': 'tsx prisma/seed.ts',
    },
  },
  
  clerk: {
    id: 'clerk',
    name: 'Clerk',
    description: 'Authentication and user management made simple',
    category: 'auth',
    requires: [],
    dependencies: [
      { name: '@clerk/nextjs', version: '^6.0.0' },
    ],
    devDependencies: [],
    files: [
      { path: 'middleware.ts', template: 'clerkMiddleware' },
      { path: '.env.local', template: 'clerkEnvLocal' },
      { path: 'app/sign-in/[[...sign-in]]/page.tsx', template: 'clerkSignInPage' },
      { path: 'app/sign-up/[[...sign-up]]/page.tsx', template: 'clerkSignUpPage' },
      { path: 'components/user-button.tsx', template: 'clerkUserButton' },
    ],
    modifyFiles: [
      { path: 'app/layout.tsx', template: 'clerkLayout' },
    ],
  },
};

// ============================================
// FILE TEMPLATES
// ============================================

const templates = {
  // tRPC templates
  trpcClient: () => `'use client';

import { createTRPCReact } from '@trpc/react-query';
import { type AppRouter } from '@/server/routers/_app';

export const trpc = createTRPCReact<AppRouter>({});`,

  trpcServer: () => `import 'server-only';

import { createHydrationHelpers } from '@trpc/react-query/rsc';
import { headers } from 'next/headers';
import { cache } from 'react';

import { createCaller, createTRPCContext } from '@/server/trpc';
import { createQueryClient } from './query-client';

const createContext = cache(async () => {
  const heads = new Headers(await headers());
  heads.set('x-trpc-source', 'rsc');

  return createTRPCContext({
    headers: heads,
  });
});

const getQueryClient = cache(createQueryClient);
const caller = createCaller(createContext);

export const { trpc: api, HydrateClient } = createHydrationHelpers<typeof caller>(
  caller,
  getQueryClient
);`,

  trpcApiRoute: () => `import { fetchRequestHandler } from '@trpc/server/adapters/fetch';
import { type NextRequest } from 'next/server';

import { appRouter } from '@/server/routers/_app';
import { createTRPCContext } from '@/server/trpc';

const handler = (req: NextRequest) =>
  fetchRequestHandler({
    endpoint: '/api/trpc',
    req,
    router: appRouter,
    createContext: () => createTRPCContext({ headers: req.headers }),
    onError:
      process.env.NODE_ENV === 'development'
        ? ({ path, error }) => {
            console.error(
              '❌ tRPC failed on ' + (path ?? '<no-path>') + ': ' + error.message
            );
          }
        : undefined,
  });

export { handler as GET, handler as POST };`,

  trpcContext: () => `import { initTRPC } from '@trpc/server';
import superjson from 'superjson';
import { ZodError } from 'zod';

export const createTRPCContext = async (opts: { headers: Headers }) => {
  return opts;
};

const t = initTRPC.context<typeof createTRPCContext>().create({
  transformer: superjson,
  errorFormatter({ shape, error }) {
    return {
      ...shape,
      data: {
        ...shape.data,
        zodError:
          error.cause instanceof ZodError ? error.cause.flatten() : null,
      },
    };
  },
});

export const createCallerFactory = t.createCallerFactory;
export const createTRPCRouter = t.router;
export const publicProcedure = t.procedure;`,

  trpcRootRouter: () => `import { createTRPCRouter } from '@/server/trpc';
import { postRouter } from './post';

export const appRouter = createTRPCRouter({
  post: postRouter,
});

export type AppRouter = typeof appRouter;`,

  trpcPostRouter: () => `import { z } from 'zod';
import { createTRPCRouter, publicProcedure } from '@/server/trpc';

export const postRouter = createTRPCRouter({
  hello: publicProcedure
    .input(z.object({ text: z.string() }))
    .query(({ input }) => {
      return {
        greeting: 'Hello ' + input.text,
      };
    }),

  getAll: publicProcedure.query(() => {
    return [
      { id: '1', title: 'First Post' },
      { id: '2', title: 'Second Post' },
    ];
  }),

  create: publicProcedure
    .input(z.object({ title: z.string().min(1) }))
    .mutation(({ input }) => {
      return {
        id: Math.random().toString(),
        title: input.title,
      };
    }),
});`,

  queryClient: () => `import { QueryClient } from '@tanstack/react-query';
import { cache } from 'react';

export const createQueryClient = cache(
  () =>
    new QueryClient({
      defaultOptions: {
        queries: {
          staleTime: 30 * 1000,
        },
      },
    })
);`,

  // Prisma templates
  prismaSchema: (ctx) => `generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "${ctx.databaseProvider || 'postgresql'}"
  url      = env("DATABASE_URL")
}

model Post {
  id        String   @id @default(cuid())
  title     String
  content   String?
  published Boolean  @default(false)
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
}`,

  prismaClient: () => `import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const db = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db;`,

  envExample: (ctx) => {
    const dbUrl = ctx.databaseProvider === 'sqlite' 
      ? 'file:./dev.db' 
      : ctx.databaseProvider === 'postgresql' 
        ? 'postgresql://user:password@localhost:5432/mydb' 
        : 'mysql://user:password@localhost:3306/mydb';
    return `# Database
DATABASE_URL="${dbUrl}"`;
  },

  // Clerk templates
  clerkMiddleware: () => `import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server';

const isProtectedRoute = createRouteMatcher([
  '/dashboard(.*)',
  '/api/protected(.*)',
]);

export default clerkMiddleware(async (auth, req) => {
  if (isProtectedRoute(req)) await auth.protect();
});

export const config = {
  matcher: [
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    '/(api|trpc)(.*)',
  ],
};`,

  clerkEnvLocal: () => `# Clerk Authentication
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=
CLERK_SECRET_KEY=
NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in
NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up
NEXT_PUBLIC_CLERK_AFTER_SIGN_IN_URL=/
NEXT_PUBLIC_CLERK_AFTER_SIGN_UP_URL=/`,

  clerkSignInPage: () => `import { SignIn } from '@clerk/nextjs';

export default function SignInPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-8">
      <SignIn path="/sign-in" routing="path" signUpUrl="/sign-up" />
    </main>
  );
}`,

  clerkSignUpPage: () => `import { SignUp } from '@clerk/nextjs';

export default function SignUpPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-8">
      <SignUp path="/sign-up" routing="path" signInUrl="/sign-in" />
    </main>
  );
}`,

  clerkUserButton: () => `'use client';

import { UserButton, useUser } from '@clerk/nextjs';
import Link from 'next/link';

export function UserNav() {
  const { isSignedIn, user } = useUser();

  if (!isSignedIn) {
    return (
      <div className="flex items-center gap-4">
        <Link
          href="/sign-in"
          className="px-4 py-2 text-sm font-medium text-gray-700 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white"
        >
          Sign In
        </Link>
        <Link
          href="/sign-up"
          className="px-4 py-2 text-sm font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
        >
          Sign Up
        </Link>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-4">
      <span className="text-sm text-gray-600 dark:text-gray-400">
        {user?.emailAddresses[0]?.emailAddress}
      </span>
      <UserButton
        appearance={{
          elements: {
            avatarBox: 'w-8 h-8',
          },
        }}
      />
    </div>
  );
}`,

  clerkLayout: (existingContent) => {
    // Wrap the children with ClerkProvider
    return existingContent.replace(
      'export default function RootLayout({',
      "import { ClerkProvider } from '@clerk/nextjs';\n\nexport default function RootLayout({"
    ).replace(
      '<body',
      '<ClerkProvider>\n      <body'
    ).replace(
      '</body>',
      '</body>\n    </ClerkProvider>'
    );
  },

  // Updated page template for create-next-app projects
  pageTsx: (ctx) => {
    const hasClerk = ctx.features.includes('clerk');
    const hasTrpc = ctx.features.includes('trpc');
    
    let content = 'import Link from "next/link";\n';
    if (hasClerk) {
      content += "import { UserNav } from '@/components/user-button';\n";
    }
    
    content += `
export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-8">
      <div className="max-w-2xl w-full text-center space-y-6">
        <div className="flex justify-end w-full">
          ${hasClerk ? '<UserNav />' : ''}
        </div>
        
        <h1 className="text-5xl font-bold tracking-tight">
          Welcome to your new app!
        </h1>
        <p className="text-xl text-gray-600 dark:text-gray-400">
          Built with Next.js 15 + TypeScript + Tailwind CSS
        </p>
        
        <div className="flex flex-wrap justify-center gap-4 pt-4">
`;

    if (hasTrpc) {
      content += `          <Link 
            href="/api/trpc"
            className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            tRPC API
          </Link>
`;
    }
    
    if (hasClerk) {
      content += `          <Link 
            href="/dashboard"
            className="px-6 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
          >
            Dashboard
          </Link>
`;
    }
    
    content += `        </div>

        <div className="pt-8 text-sm text-gray-500">
          <p>Features included:</p>
          <ul className="list-disc list-inside mt-2 space-y-1">
            <li>Next.js 15 with App Router</li>
            <li>TypeScript with strict mode</li>
            <li>Tailwind CSS</li>
`;

    if (hasTrpc) {
      if (feature?.requires) {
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

function validateFeatures(features) {
  const errors = [];
  const warnings = [];
  
  for (const featureId of features) {
    const feature = featureRegistry[featureId];
    if (!feature) {
      errors.push(`Unknown feature: ${featureId}`);
      continue;
    }
    
    if (feature.requires) {
      for (const req of feature.requires) {
        if (!features.includes(req)) {
          warnings.push(`${feature.name} requires ${featureRegistry[req]?.name || req} - will be auto-included`);
        }
      }
    }
  }
  
  return { valid: errors.length === 0, errors, warnings };
}

function runCommand(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { ...options, stdio: 'inherit' });
    
    child.on('close', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`Command failed with code ${code}`));
      }
    });
    
    child.on('error', reject);
  });
}

function writeFile(filePath, content) {
  const dir = dirname(filePath);
  mkdirSync(dir, { recursive: true });
  writeFileSync(filePath, content);
}

function readFile(filePath) {
  if (!existsSync(filePath)) return null;
  return readFileSync(filePath, 'utf-8');
}

// ============================================
// PROJECT GENERATION
// ============================================

async function runCreateNextApp(projectName, packageManager, useTurbopack) {
  const spin = spinner();
  spin.start('Running create-next-app...');
  
  try {
    const packageManagerFlag = {
      'npm': '--use-npm',
      'pnpm': '--use-pnpm',
      'yarn': '--use-yarn',
      'bun': '--use-bun',
    }[packageManager];

    const turbopackFlag = useTurbopack ? '--turbopack' : '--no-turbopack';

    const args = [
      'create-next-app@latest',
      projectName,
      '--typescript',
      '--tailwind',
      '--eslint',
      '--app',
      '--src-dir=false',
      '--import-alias', '@/*',
      packageManagerFlag,
      turbopackFlag,
    ];

    await runCommand('npx', args, { cwd: process.cwd() });
    
    spin.stop('create-next-app completed!');
  } catch (error) {
    spin.stop('create-next-app failed');
    throw error;
  }
}

async function addFeatures(ctx) {
  const spin = spinner();
  spin.start('Adding selected features...');
  
  try {
    const { projectPath, features, databaseProvider } = ctx;
    
    // Generate feature files
    for (const featureId of features) {
      const feature = featureRegistry[featureId];
      if (!feature || !feature.files) continue;
      
      for (const fileDef of feature.files) {
        const templateFn = templates[fileDef.template];
        if (!templateFn) continue;
        
        const content = templateFn(ctx);
        writeFile(join(projectPath, fileDef.path), content);
      }
    }
    
    // Modify existing files (like layout.tsx)
    for (const featureId of features) {
      const feature = featureRegistry[featureId];
      if (!feature || !feature.modifyFiles) continue;
      
      for (const fileDef of feature.modifyFiles) {
        const templateFn = templates[fileDef.template];
        if (!templateFn) continue;
        
        const filePath = join(projectPath, fileDef.path);
        const existingContent = readFile(filePath);
        
        if (existingContent) {
          const newContent = templateFn(existingContent);
          writeFile(filePath, newContent);
        }
      }
    }
    
    // Update page.tsx with feature information
    const pageContent = templates.pageTsx(ctx);
    writeFile(join(projectPath, 'app', 'page.tsx'), pageContent);
    
    spin.stop('Features added!');
  } catch (error) {
    spin.stop('Error adding features');
    throw error;
  }
}

async function updatePackageJson(ctx) {
  const spin = spinner();
  spin.start('Updating package.json...');
  
  try {
    const { projectPath, features, packageManager } = ctx;
    const packageJsonPath = join(projectPath, 'package.json');
    
    // Read existing package.json
    const packageJson = JSON.parse(readFile(packageJsonPath));
    
    // Add feature scripts
    for (const featureId of features) {
      const feature = featureRegistry[featureId];
      if (!feature) continue;
      
      if (feature.scripts) {
        packageJson.scripts = { ...packageJson.scripts, ...feature.scripts };
      }
    }
    
    // Write updated package.json
    writeFile(packageJsonPath, JSON.stringify(packageJson, null, 2));
    
    spin.stop('package.json updated!');
  } catch (error) {
    spin.stop('Error updating package.json');
    throw error;
  }
}

async function installFeatureDependencies(ctx) {
  const spin = spinner();
  spin.start('Installing feature dependencies...');
  
  try {
    const { projectPath, features, packageManager } = ctx;
    
    // Collect all dependencies
    const dependencies = [];
    const devDependencies = [];
    
    for (const featureId of features) {
      const feature = featureRegistry[featureId];
      if (!feature) continue;
      
      for (const dep of feature.dependencies || []) {
        dependencies.push(`${dep.name}@${dep.version}`);
      }
      for (const dep of feature.devDependencies || []) {
        devDependencies.push(`${dep.name}@${dep.version}`);
      }
    }
    
    // Install dependencies
    if (dependencies.length > 0) {
      await runCommand(packageManager, ['add', ...dependencies], { cwd: projectPath });
    }
    
    // Install dev dependencies
    if (devDependencies.length > 0) {
      await runCommand(packageManager, ['add', '-D', ...devDependencies], { cwd: projectPath });
    }
    
    spin.stop('Dependencies installed!');
  } catch (error) {
    spin.stop('Error installing dependencies');
    throw error;
  }
}

async function runPostInstallHooks(ctx) {
  const spin = spinner();
  spin.start('Running post-installation setup...');
  
  try {
    const { projectPath, features } = ctx;
    
    for (const featureId of features) {
      const feature = featureRegistry[featureId];
      if (feature?.postInstall) {
        for (const hook of feature.postInstall) {
          if (hook === 'prisma:generate') {
            try {
              await runCommand('npx', ['prisma', 'generate'], { cwd: projectPath });
            } catch (e) {
              // Prisma generate may fail if no schema exists yet, that's ok
            }
          }
        }
      }
    }
    
    spin.stop('Post-installation complete!');
  } catch (error) {
    spin.stop('Error in post-installation');
    throw error;
  }
}

// ============================================
// CLI FLOW
// ============================================

async function main() {
  intro('\n🚀 Create Drew App\n');
  
  console.log('┌─────────────────────────────────────────┐');
  console.log('│  Built on create-next-app               │');
  console.log('│  • Next.js 15 with App Router           │');
  console.log('│  • TypeScript with strict mode          │');
  console.log('│  • Tailwind CSS                         │');
  console.log('│  • ESLint + Path aliases                │');
  console.log('└─────────────────────────────────────────┘\n');

  // Project name
  const projectName = await text({
    message: 'What is your project name?',
    placeholder: 'my-awesome-app',
    validate: (value) => {
      if (!value) return 'Project name is required';
      if (!/^[a-zA-Z0-9-_]+$/.test(value)) {
        return 'Project name can only contain letters, numbers, hyphens, and underscores';
      }
    }
  });

  if (isCancel(projectName)) {
    cancel('Operation cancelled.');
    process.exit(0);
  }

  // Package manager selection
  const packageManager = await select({
    message: 'Choose a package manager:',
    options: [
      { value: 'npm', label: 'npm' },
      { value: 'pnpm', label: 'pnpm', hint: 'Recommended' },
      { value: 'yarn', label: 'yarn' },
      { value: 'bun', label: 'bun' },
    ],
    initialValue: 'npm'
  });

  if (isCancel(packageManager)) {
    cancel('Operation cancelled.');
    process.exit(0);
  }

  // Turbopack selection
  const useTurbopack = await confirm({
    message: 'Use Turbopack for development?',
    initialValue: true
  });

  if (isCancel(useTurbopack)) {
    cancel('Operation cancelled.');
    process.exit(0);
  }

  // Feature selection
  const features = await multiselect({
    message: 'Select additional features (optional):',
    options: [
      { 
        value: 'trpc', 
        label: 'tRPC', 
        hint: 'End-to-end typesafe APIs' 
      },
      { 
        value: 'prisma', 
        label: 'Prisma ORM', 
        hint: 'Type-safe database ORM' 
      },
      { 
        value: 'clerk', 
        label: 'Clerk Auth', 
        hint: 'Authentication and user management' 
      },
    ]
  });

  if (isCancel(features)) {
    cancel('Operation cancelled.');
    process.exit(0);
  }

  // Database provider selection (if Prisma selected)
  let databaseProvider = 'postgresql';
  if (features.includes('prisma')) {
    databaseProvider = await select({
      message: 'Choose your database provider:',
      options: [
        { value: 'postgresql', label: 'PostgreSQL', hint: 'Recommended for production' },
        { value: 'mysql', label: 'MySQL' },
        { value: 'sqlite', label: 'SQLite', hint: 'Good for development' },
      ],
      initialValue: 'postgresql'
    });

    if (isCancel(databaseProvider)) {
      cancel('Operation cancelled.');
      process.exit(0);
    }
  }

  // Validate and resolve dependencies
  const validation = validateFeatures(features);
  const resolvedFeatures = resolveDependencies(features);
  
  // Show warnings
  if (validation.warnings.length > 0) {
    console.log('\n⚠️  Note:');
    validation.warnings.forEach(w => console.log(`   ${w}`));
    console.log('');
  }

  // Show summary
  console.log('\n📋 Configuration Summary:');
  console.log(`   Project Name: ${projectName}`);
  console.log(`   Package Manager: ${packageManager}`);
  console.log(`   Turbopack: ${useTurbopack ? 'Yes' : 'No'}`);
  console.log(`   Features: ${resolvedFeatures.length > 0 ? resolvedFeatures.map(f => featureRegistry[f]?.name || f).join(', ') : 'None (base only)'}`);
  if (resolvedFeatures.includes('prisma')) {
    console.log(`   Database: ${databaseProvider}`);
  }
  console.log('');

  // Confirmation
  const shouldProceed = await confirm({
    message: 'Create project with these settings?',
    initialValue: true
  });

  if (isCancel(shouldProceed) || !shouldProceed) {
    cancel('Operation cancelled.');
    process.exit(0);
  }

  // Create project
  const projectPath = join(process.cwd(), projectName);
  
  if (existsSync(projectPath)) {
    const shouldOverwrite = await confirm({
      message: `Directory ${projectName} already exists. Overwrite?`,
      initialValue: false
    });
    
    if (isCancel(shouldOverwrite) || !shouldOverwrite) {
      cancel('Operation cancelled.');
      process.exit(0);
    }
  }

  try {
    const ctx = {
      projectName,
      projectPath,
      packageManager,
      features: resolvedFeatures,
      databaseProvider,
      useTurbopack,
    };

    // Step 1: Run create-next-app
    await runCreateNextApp(projectName, packageManager, useTurbopack);

    // Step 2: Add selected features
    if (resolvedFeatures.length > 0) {
      await addFeatures(ctx);
      await updatePackageJson(ctx);
      await installFeatureDependencies(ctx);
      await runPostInstallHooks(ctx);
    }

    // Success message
    console.log('\n');
    note(\`Project created at: \${projectPath}\`, '✅ Success!');
    
    const nextSteps = [
      \`cd \${projectName}\`,
    ];
    
    if (resolvedFeatures.includes('prisma')) {
      nextSteps.push('cp .env.example .env');
      nextSteps.push('# Update DATABASE_URL in .env with your database credentials');
      nextSteps.push('npx prisma migrate dev --name init');
    }
    
    if (resolvedFeatures.includes('clerk')) {
      if (!resolvedFeatures.includes('prisma')) {
        nextSteps.push('# Add your Clerk API keys to .env.local:');
        nextSteps.push('# NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=your_key');
        nextSteps.push('# CLERK_SECRET_KEY=your_secret');
      }
    }
    
    nextSteps.push(\`\${packageManager} run dev\`);

    outro(\`✨ Your new app is ready!\n\nNext steps:\n\${nextSteps.map(step => \`  \${step}\`).join('\n')}\n\nHappy coding! 🎉\n\`);
    
  } catch (error) {
    console.error('\n❌ Error:', error.message);
    process.exit(1);
  }
}

main().catch(console.error);
