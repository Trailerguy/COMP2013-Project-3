//backend server for thrift happens online shop
//imports
import express, {response, type Express} from "express";
import mongoose from "mongoose";
import cors from "cors";
import "dotenv/config";
import ClothesItem from "./models/clothesItem";
import User from "./models/user";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { authenticateUser, requireAdmin } from "./middleware/authMiddleware";

//consts
const server: Express = express();
const port: Number = 3000;
const {MONGO_URI, JWT_SECRET} = process.env;

//middleware
server.use(express.urlencoded({extended: true}));
server.use(express.json());
server.use(cors());

//connect to db and start server

if(!MONGO_URI || !JWT_SECRET){
    throw new Error("Mongo URI or Jwt_Secret is not found in .env file");
}

mongoose.connect(MONGO_URI).then(() => server.listen(port, () => {
    console.log(`Connected to DB\nServer is listening on port ${port}`);
})).catch((error) => console.log(error));

//routes
//root route
server.get("/", (request, response) => {
    response.send("Server is Live");
});

//GET data api route
server.get("/data", async (request, response) => {
    try {
        const data = await ClothesItem.find();
        response.status(200).send(data);
    } catch (error) {
        console.log(error);
        response.status(500).send(error);
    }
});

//POST route to add a clothing items to database
server.post("/data",
    authenticateUser,
    requireAdmin,
    async (request, response) =>{
    const {
        id,
        name,
        image,
        fit,
        category,
        size,
        color,
        description,
        price,
        quantity,
        itemQuantity}
        = request.body;
    const newArticle = new ClothesItem({
        id,
        name,
        image,
        fit,
        category,
        size,
        color,
        description,
        price,
        quantity,
        itemQuantity,
    });
    try{
        await newArticle.save();
        response.status(201).send({message: `The new item with id ${id} has been added successfully`,
        });
    }
    catch (error) {
        console.log(error);
        response.status(500).send(error);
    }
});

//DELETE route to delete clothes by id
server.delete("/data/:id",
    authenticateUser,
    requireAdmin,
    async (request, response) => {
    const id = Number(request.params.id); //must reconvert back to number due to arriving as string
    try{
        await ClothesItem.findOneAndDelete({ id });
        response.status(201).send({message: `Item with id ${id} has been successfully deleted`});
    } catch(error){
        console.log(error);
        response.status(500).send(error);
    }
});

//PATCH route to edit one clothes article by id
server.patch("/data/:id",
    authenticateUser,
    requireAdmin,
    async (request, response) => {
    const id = Number(request.params.id);
    const clothesArticle = request.body;
    console.log(clothesArticle);
    try {
        await ClothesItem.findOneAndUpdate({ id }, {...clothesArticle});
        response.status(201).send({message: `Item with id ${id} has been successfully updated`});
    } catch (error) {
        console.log(error);
        response.status(500).send(error);
    }
});

//POST route to create new users
server.post("/register", async (request, response) => {
    const {username, password} = request.body;
    try {
        const hashedPassword = await bcrypt.hash(password, 10);
        const newUser = new User({username,
            password: hashedPassword,
            role: "customer",
        });
        await newUser.save();
        response.status(200).send({message: `User ${username} is created`});
    } catch (error) {
        if(error instanceof mongoose.mongo.MongoServerError && 
            error.code === 11000) {
                return response.status(409).send({message: "Username already exists"});
        }
        console.log(error);
    }
});

//POST Login route to authenticate users by finding their username and comparing it
//against their hash password they entered to log in
server.post("/login", async (request, response) => {
    const {username, password} = request.body;
    try {
        //checking for username on db
        const loginUser = await User.findOne({username});
        if(!loginUser) {
            return response.status(400).send({message: "Incorrect username or password"});
        }
        //checking if password is matches password in db
        const matchPassword = await bcrypt.compare(password, loginUser.password);
        if(!matchPassword) {
            return response.status(400).send({message: "Incorrect username or password"});
        }
        //User is authenticated, create unique jwt token confirming authenticity of user
        const jwtToken = jwt.sign({id: loginUser._id, username, role: loginUser.role,},
            JWT_SECRET, {expiresIn: "1h",}
        );
        return response.status(200).send({message: "User is Authenticated", token: jwtToken});
    } catch (error) {
        console.log(error);
        response.status(500).send(error);
    }
});