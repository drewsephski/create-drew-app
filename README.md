# Create Drew App

A modern CLI tool for scaffolding Next.js web applications, built on top of `create-next-app` with optional tRPC, Prisma, and Clerk authentication - featuring beautiful interactive prompts similar to create-t3-app.

## Features

- 🚀 **Built on create-next-app** - Uses the official Next.js scaffolding
- 📦 **Next.js 15** with App Router and React 19
- ⚡ **TypeScript First** with strict mode enabled
- 🎨 **Tailwind CSS** pre-configured
- 🔐 **Clerk Authentication** - Modern auth with pre-built UI components
- 🔧 **Optional Features**: tRPC, Prisma ORM
- 📁 **Project Structure** best practices out of the box
- 🎯 **Zero Configuration** ready to run

## Tech Stack

### Base Stack (via create-next-app)
- Next.js 15+ with App Router
- TypeScript with strict mode
- Tailwind CSS
- ESLint + Path aliases (`@/*`)

### Optional Features
- **tRPC** - End-to-end typesafe APIs with React Query
- **Prisma ORM** - Type-safe database ORM with automatic migrations
- **Clerk** - Authentication and user management (no database required)

## Installation

### Using npx (Recommended)

```bash
npx create-drew-app
```

### Global Installation

```bash
npm install -g create-drew-app
```

### Development Mode

```bash
git clone https://github.com/drewsephski/create-drew-app.git
cd create-drew-app
npm install
npm link
```

## Usage

### Interactive Mode

```bash
create-drew-app
# or
cda
```

### Direct Usage with Project Name

```bash
npx create-drew-app my-awesome-app
```

## CLI Workflow

The CLI will guide you through:

1. **Project Name** - Choose a name for your new project
2. **Package Manager** - npm, pnpm, yarn, or bun
3. **Turbopack** - Enable/disable Turbopack for development
4. **Feature Selection** - Optional tRPC, Prisma, Clerk
5. **Database Provider** - PostgreSQL, MySQL, or SQLite (if using Prisma)
6. **Automatic Setup** - create-next-app runs first, then features are added

## Examples

### Create a Basic Next.js App

```bash
npx create-drew-app my-blog
# Select your preferred package manager
# Enable Turbopack (optional)
# No additional features (base stack only)
cd my-blog
npm run dev
```

### Create a Full-Stack App with tRPC and Prisma

```bash
npx create-drew-app my-fullstack-app
# Select tRPC and Prisma features
# Choose PostgreSQL as database
cd my-fullstack-app
cp .env.example .env
# Update DATABASE_URL in .env
npx prisma migrate dev --name init
npm run dev
```

### Create an App with Clerk Authentication

```bash
npx create-drew-app my-auth-app
# Select Clerk feature
# Turbopack enabled (recommended)
cd my-auth-app
# Add your Clerk API keys to .env.local:
# NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=your_key
# CLERK_SECRET_KEY=your_secret
npm run dev
```

### Create an App with All Features

```bash
npx create-drew-app my-complete-app
# Select tRPC, Prisma, and Clerk
# Choose your database provider
cd my-complete-app
cp .env.example .env
# Update DATABASE_URL in .env
# Add your Clerk API keys to .env.local
npx prisma migrate dev --name init
npm run dev
```

## Project Structure

```
my-project/
├── app/                    # Next.js App Router
│   ├── api/               # API routes
│   │   └── trpc/          # tRPC API route (if selected)
│   ├── sign-in/           # Clerk sign-in page (if selected)
│   │   └── [[...sign-in]]
│   ├── sign-up/           # Clerk sign-up page (if selected)
│   │   └── [[...sign-up]]
│   ├── layout.tsx         # Root layout
│   ├── page.tsx           # Home page
│   └── globals.css        # Global styles
├── components/            # React components
│   └── user-button.tsx    # Clerk user nav (if selected)
├── lib/                   # Utility functions
│   ├── utils.ts           # Helper utilities
│   ├── trpc/              # tRPC client (if selected)
│   └── db.ts              # Prisma client (if selected)
├── server/                # Server-side code
│   ├── trpc.ts            # tRPC context
│   └── routers/           # tRPC routers
├── prisma/                # Prisma schema (if selected)
│   └── schema.prisma
├── middleware.ts          # Clerk middleware (if selected)
├── package.json
├── tsconfig.json
├── next.config.js
├── .env.local             # Clerk env vars (if selected)
├── .env.example           # Database env vars (if selected)
└── README.md
```

## Generated Project Commands

After creating your project, the following scripts are available:

```bash
npm run dev      # Start development server
npm run build    # Build for production
npm run start    # Start production server
npm run lint     # Run ESLint
```

### Prisma Commands (if selected)

```bash
npm run prisma:generate   # Generate Prisma client
npm run prisma:migrate    # Run database migrations
npm run prisma:studio     # Open Prisma Studio
npm run prisma:seed       # Run database seed
```

## Environment Variables

### Clerk Authentication (if selected)

Create a `.env.local` file with your Clerk credentials:

```bash
# Clerk Authentication
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
CLERK_SECRET_KEY=sk_test_...
NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in
NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up
NEXT_PUBLIC_CLERK_AFTER_SIGN_IN_URL=/
NEXT_PUBLIC_CLERK_AFTER_SIGN_UP_URL=/
```

Get your API keys from [Clerk Dashboard](https://dashboard.clerk.com/)

### Database (if using Prisma)

The generated project includes an `.env.example` file with required variables:

```bash
# Database
DATABASE_URL="postgresql://user:password@localhost:5432/mydb"
```

## Architecture

This CLI is built on top of `create-next-app` to ensure:

- **Always up-to-date**: Uses the official Next.js scaffolding
- **Reduced maintenance**: No need to maintain base template
- **Best practices**: Inherits create-next-app optimizations
- **Feature layering**: Adds optional features after base setup

### How It Works

1. **create-next-app runs first** with your chosen package manager
2. **Feature files are added** on top of the generated project
3. **Dependencies are installed** using your selected package manager
4. **Post-install hooks run** (e.g., Prisma generate)

## Clerk Authentication

Clerk provides a complete authentication solution with:

- **Pre-built UI components** - Sign-in, sign-up, and user profile
- **Middleware protection** - Route-level access control
- **User management** - Built-in user dashboard
- **Multiple auth methods** - Email/password, OAuth, magic links
- **No database required** - Clerk manages user data

### Protecting Routes

The generated `middleware.ts` includes example route protection:

```typescript
const isProtectedRoute = createRouteMatcher([
  '/dashboard(.*)',
  '/api/protected(.*)',
]);
```

### Using Authentication in Components

```typescript
import { useUser } from '@clerk/nextjs';

export default function MyComponent() {
  const { isSignedIn, user } = useUser();
  
  if (!isSignedIn) {
    return <div>Please sign in</div>;
  }
  
  return <div>Hello, {user.firstName}!</div>;
}
```

## Contributing

We welcome contributions! Here's how to get started:

1. Fork the repository
2. Create a new branch: `git checkout -b feature/amazing-feature`
3. Make your changes
4. Test the CLI locally: `npm link && create-drew-app test-project`
5. Submit a pull request

### Adding New Features

1. Add the feature to the `featureRegistry` in `cli.js`
2. Define dependencies, files, and templates
3. Test thoroughly with different combinations
4. Update documentation

## Development

### Local Development

```bash
git clone https://github.com/drewsephski/create-drew-app.git
cd create-drew-app
npm install
npm link  # Create global symlink
create-drew-app test-project  # Test locally
```

## Troubleshooting

### Common Issues

**Permission Denied**

```bash
sudo npm install -g create-drew-app
# or use npx
npx create-drew-app
```

**Node.js Version**

Requires Node.js 18+. Check your version:
```bash
node --version
```

**Installation Fails**

- Check Node.js version (requires 18+)
- Ensure sufficient disk space
- Try clearing npm cache: `npm cache clean --force`

**Clerk Authentication Not Working**

- Ensure you've added your API keys to `.env.local`
- Check that the keys are from the correct Clerk environment
- Verify the middleware is configured for your protected routes

### Getting Help

- Open an issue on GitHub
- Check existing issues for solutions

## License

MIT © [Drew Sepeczi](https://github.com/drewsephski)

## Related Projects

- [create-t3-app](https://github.com/t3-oss/create-t3-app) - Inspiration for this CLI
- [create-next-app](https://github.com/vercel/next.js/tree/canary/packages/create-next-app) - Official Next.js CLI
- [Clerk](https://clerk.com/) - Authentication platform

## Acknowledgments

- [@clack/prompts](https://github.com/natemoo-re/clack) for the beautiful CLI prompts
- The create-t3-app team for the inspiration
- The Next.js team for create-next-app
- All contributors who help improve this tool
