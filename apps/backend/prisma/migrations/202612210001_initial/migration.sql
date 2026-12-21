CREATE TYPE "Diet" AS ENUM ('veg', 'jain', 'eggetarian', 'nonveg');
CREATE TYPE "DishDiet" AS ENUM ('veg', 'egg', 'nonveg');
CREATE TYPE "OrderStatus" AS ENUM ('PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED');

CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT,
    "passwordHash" TEXT,
    "isEvaluation" BOOLEAN NOT NULL DEFAULT false,
    "diet" "Diet" NOT NULL DEFAULT 'nonveg',
    "allergens" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "city" TEXT NOT NULL,
    "address" TEXT,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "budgetPaise" INTEGER CHECK ("budgetPaise" >= 0),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Restaurant" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "cuisine" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "rating" DOUBLE PRECISION NOT NULL,
    "openHours" TEXT NOT NULL,
    "isOpen" BOOLEAN NOT NULL,
    "priceBand" INTEGER NOT NULL,
    CONSTRAINT "Restaurant_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Dish" (
    "id" TEXT NOT NULL,
    "restaurantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "vegType" "DishDiet" NOT NULL,
    "jainFriendly" BOOLEAN NOT NULL,
    "spiceLevel" INTEGER NOT NULL,
    "allergens" TEXT[] NOT NULL,
    "pricePaise" INTEGER NOT NULL CHECK ("pricePaise" > 0),
    "prepMinutes" INTEGER NOT NULL CHECK ("prepMinutes" > 0),
    "rating" DOUBLE PRECISION NOT NULL,
    CONSTRAINT "Dish_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Dish_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "Restaurant"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "Cart" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 0 CHECK ("version" >= 0),
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Cart_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Cart_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "Cart_id_userId_key" ON "Cart"("id", "userId");

CREATE TABLE "CartItem" (
    "cartId" TEXT NOT NULL,
    "dishId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL CHECK ("quantity" > 0),
    CONSTRAINT "CartItem_pkey" PRIMARY KEY ("cartId", "dishId"),
    CONSTRAINT "CartItem_cartId_fkey" FOREIGN KEY ("cartId") REFERENCES "Cart"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "CartItem_dishId_fkey" FOREIGN KEY ("dishId") REFERENCES "Dish"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "Confirmation" (
    "idHash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "cartId" TEXT NOT NULL,
    "cartVersion" INTEGER NOT NULL,
    "items" JSONB NOT NULL,
    "totalPaise" INTEGER NOT NULL CHECK ("totalPaise" > 0),
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    CONSTRAINT "Confirmation_pkey" PRIMARY KEY ("idHash"),
    CONSTRAINT "Confirmation_cartId_userId_fkey" FOREIGN KEY ("cartId", "userId") REFERENCES "Cart"("id", "userId") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "Order" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "restaurantId" TEXT NOT NULL,
    "confirmationIdHash" TEXT NOT NULL,
    "status" "OrderStatus" NOT NULL DEFAULT 'PLACED',
    "totalPaise" INTEGER NOT NULL CHECK ("totalPaise" > 0),
    "etaMinutes" INTEGER NOT NULL CHECK ("etaMinutes" > 0),
    "deliveryAddress" TEXT,
    "deliveryCity" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "nextStatusAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    CONSTRAINT "Order_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Order_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Order_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "Restaurant"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Order_confirmationIdHash_fkey" FOREIGN KEY ("confirmationIdHash") REFERENCES "Confirmation"("idHash") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "OrderItem" (
    "orderId" TEXT NOT NULL,
    "dishId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL CHECK ("quantity" > 0),
    "unitPricePaise" INTEGER NOT NULL CHECK ("unitPricePaise" > 0),
    CONSTRAINT "OrderItem_pkey" PRIMARY KEY ("orderId", "dishId"),
    CONSTRAINT "OrderItem_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "OrderItem_dishId_fkey" FOREIGN KEY ("dishId") REFERENCES "Dish"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
CREATE INDEX "Restaurant_city_cuisine_idx" ON "Restaurant"("city", "cuisine");
CREATE INDEX "Dish_restaurantId_vegType_idx" ON "Dish"("restaurantId", "vegType");
CREATE UNIQUE INDEX "Cart_userId_key" ON "Cart"("userId");
CREATE INDEX "Confirmation_cartId_cartVersion_idx" ON "Confirmation"("cartId", "cartVersion");
CREATE INDEX "Confirmation_expiresAt_idx" ON "Confirmation"("expiresAt");
CREATE UNIQUE INDEX "Order_confirmationIdHash_key" ON "Order"("confirmationIdHash");
CREATE INDEX "Order_userId_createdAt_idx" ON "Order"("userId", "createdAt");
CREATE INDEX "Order_nextStatusAt_idx" ON "Order"("nextStatusAt");
